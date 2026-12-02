import express from "express";
import axios from "axios";
import jwt from "jsonwebtoken";
import { body, param } from "express-validator";
import Entry from "../models/Entry.js";
import Activity from "../models/Activity.js";
import Comment from "../models/Comment.js";
import User from "../models/User.js";
import auth from "../middleware/auth.js";
import admin from "../middleware/admin.js";
import validate from "../middleware/validate.js";
import { actionLimiter } from "../middleware/rateLimit.js";
import { escapeRegex, containsRegex } from "../utils/text.js";
import { BoundedMap } from "../utils/boundedMap.js";
import { removeLoggedFilm } from "../services/watchlist.js";
import { deleteEntryCascade } from "../services/cleanup.js";

const router = express.Router();

async function getRequestUser(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;

  try {
    const decoded = jwt.verify(authHeader.split(" ")[1], process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select("_id role").lean();
    if (!user) return null;
    return {
      id: user._id.toString(),
      role: user.role || "user",
    };
  } catch {
    return null;
  }
}

/** Gives entries saved without TMDB art the backdrop / high-res poster. Fire-and-forget. */
function backfillArtwork(tmdbId, details) {
  const jobs = [];
  if (details.backdrop) {
    jobs.push(Entry.updateMany({ tmdbId, $or: [{ backdrop: null }, { backdrop: "" }] }, { $set: { backdrop: details.backdrop } }));
  }
  if (details.poster?.startsWith("https://image.tmdb.org/")) {
    jobs.push(Entry.updateMany({ tmdbId, poster: { $not: /^https:\/\/image\.tmdb\.org\// } }, { $set: { poster: details.poster } }));
  }
  Promise.all(jobs).catch((err) => console.warn("Artwork backfill failed:", err.message));
}

/** Counts ratings into ten buckets (1..10 = half-stars 0.5..5) for the movie-page histogram. */
export function buildRatingDistribution(entries) {
  const buckets = Array.from({ length: 10 }, (_, i) => ({ rating: i + 1, count: 0 }));
  for (const entry of entries) {
    const bucket = Math.min(10, Math.max(1, Math.round(Number(entry.rating) || 0)));
    if (Number(entry.rating) > 0) buckets[bucket - 1].count += 1;
  }
  return buckets;
}

function canViewEntry(entry, viewer) {
  if (entry?.isPublic) return true;
  if (!viewer || !entry?.user) return false;
  const entryUserId = String(entry.user?._id || entry.user);
  return viewer.role === "admin" || entryUserId === viewer.id;
}

// ---------------------------
// OMDb client
// ---------------------------
const omdb = axios.create({
  baseURL: "https://www.omdbapi.com/",
  timeout: 10000,
});
const OMDB_KEY = process.env.OMDB_KEY;

// ---------------------------
// TMDB client (for high‑res images)
// ---------------------------
const TMDB_KEY = process.env.TMDB_KEY;
const tmdb = axios.create({
  baseURL: "https://api.themoviedb.org/3",
  timeout: 10000,
});

// Caches
const imageCache = new BoundedMap(500);      // imdbId -> { poster, backdrop, timestamp }
const detailsCache = new BoundedMap(500);    // imdbId -> full OMDb+TMDB data
const castCache = new BoundedMap(500);       // imdbId -> cast array
const videoCache = new BoundedMap(500);      // imdbId -> trailer/clip data
const CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours (since metadata rarely changes)

function tmdbImage(path, size = "w500") {
  return path ? `https://image.tmdb.org/t/p/${size}${path}` : null;
}

function normalizeName(name) {
  return name.toLowerCase().trim().replace(/[^\w\s]/g, "").replace(/\s+/g, " ").replace(/\.$/, "");
}

function normalizeGenres(genres) {
  if (!Array.isArray(genres)) return [];

  return genres
    .map((genre) => {
      if (typeof genre === "string") return genre.trim();
      if (genre && typeof genre === "object") {
        return String(genre.name || genre.id || "").trim();
      }
      return "";
    })
    .filter(Boolean);
}

function normalizeTmdbVideo(video) {
  if (!video || video.site !== "YouTube" || !video.key) return null;
  return {
    id: video.id,
    key: video.key,
    name: video.name,
    type: video.type,
    site: video.site,
    official: Boolean(video.official),
    publishedAt: video.published_at || null,
    url: `https://www.youtube.com/watch?v=${video.key}`,
    embedUrl: `https://www.youtube.com/embed/${video.key}`,
    thumbnail: `https://img.youtube.com/vi/${video.key}/hqdefault.jpg`,
  };
}

function rankTmdbVideo(video) {
  const typeRank = {
    Trailer: 50,
    Teaser: 35,
    Clip: 25,
    Featurette: 20,
    Behind: 15,
  };
  return (typeRank[video.type] || 5) + (video.official ? 10 : 0);
}

async function findTmdbTitle(imdbId, fallbackType = "movie") {
  if (!TMDB_KEY || !imdbId) return null;
  const findResponse = await tmdb.get("/find/" + imdbId, {
    params: { api_key: TMDB_KEY, external_source: "imdb_id" },
  });
  const movie = findResponse.data.movie_results?.[0];
  const tv = findResponse.data.tv_results?.[0];
  if (fallbackType === "tv" && tv) return { id: tv.id, mediaType: "tv" };
  if (movie) return { id: movie.id, mediaType: "movie" };
  if (tv) return { id: tv.id, mediaType: "tv" };
  return null;
}

// Fetch high‑res poster & backdrop from TMDB (cached)
async function enrichWithTmdbImages(imdbId) {
  if (!TMDB_KEY || !imdbId) return { poster: null, backdrop: null };
  const cached = imageCache.get(imdbId);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) return cached;
  try {
    const findResponse = await tmdb.get("/find/" + imdbId, {
      params: { api_key: TMDB_KEY, external_source: "imdb_id" },
    });
    const match = findResponse.data.movie_results?.[0] || findResponse.data.tv_results?.[0];
    const poster = match?.poster_path ? tmdbImage(match.poster_path, "w500") : null;
    const backdrop = match?.backdrop_path ? tmdbImage(match.backdrop_path, "w1280") : null;
    const result = { poster, backdrop, timestamp: Date.now() };
    imageCache.set(imdbId, result);
    return result;
  } catch (err) {
    console.warn("[TMDB] Image error:", err.message);
    return { poster: null, backdrop: null };
  }
}

async function fetchTmdbVideos(imdbId, type = "movie") {
  if (!TMDB_KEY || !imdbId) return { trailer: null, videos: [] };
  const cached = videoCache.get(imdbId);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) return cached.data;

  try {
    const title = await findTmdbTitle(imdbId, type);
    if (!title) return { trailer: null, videos: [] };

    const videosResponse = await tmdb.get(`/${title.mediaType}/${title.id}/videos`, {
      params: { api_key: TMDB_KEY },
    });
    const videos = (videosResponse.data.results || [])
      .map(normalizeTmdbVideo)
      .filter(Boolean)
      .sort((a, b) => {
        const scoreDiff = rankTmdbVideo(b) - rankTmdbVideo(a);
        if (scoreDiff) return scoreDiff;
        return String(b.publishedAt || "").localeCompare(String(a.publishedAt || ""));
      })
      .slice(0, 8);
    const trailer = videos.find(v => v.type === "Trailer") || videos[0] || null;
    const result = { trailer, videos };
    videoCache.set(imdbId, { data: result, timestamp: Date.now() });
    return result;
  } catch (err) {
    console.warn("[TMDB] Video error:", err.message);
    return { trailer: null, videos: [] };
  }
}

// Enrich cast with profile images (cached)
async function enrichCastWithImages(omdbCast, imdbId) {
  if (!TMDB_KEY || !imdbId) return omdbCast.map(a => ({ ...a, profile: null }));
  const cached = castCache.get(imdbId);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) return cached.data;
  try {
    const findResponse = await tmdb.get("/find/" + imdbId, {
      params: { api_key: TMDB_KEY, external_source: "imdb_id" },
    });
    const movie = findResponse.data.movie_results?.[0];
    if (!movie) throw new Error("No TMDB movie");
    const creditsResponse = await tmdb.get(`/movie/${movie.id}/credits`, {
      params: { api_key: TMDB_KEY },
    });
    const tmdbCast = creditsResponse.data.cast || [];
    const enriched = omdbCast.map(actor => {
      const match = tmdbCast.find(t =>
        normalizeName(t.name) === normalizeName(actor.name)
      );
      return {
        name: actor.name,
        character: actor.character || "",
        profile: match?.profile_path ? `https://image.tmdb.org/t/p/w185${match.profile_path}` : null,
      };
    });
    castCache.set(imdbId, { data: enriched, timestamp: Date.now() });
    return enriched;
  } catch (err) {
    console.warn("[TMDB] Cast error:", err.message);
    return omdbCast.map(a => ({ ...a, profile: null }));
  }
}

// Fetch all data (OMDb + TMDB images + cast) with parallel requests and caching
async function fetchOmdbDetails({ imdbId, title, type }) {
  // If imdbId is a TMDB numeric ID (not a real tt... IMDb ID), resolve it first
  if (imdbId && /^\d+$/.test(imdbId) && TMDB_KEY) {
    try {
      const mediaType = type === "tv" ? "tv" : "movie";
      const extRes = await tmdb.get(`/${mediaType}/${imdbId}/external_ids`, {
        params: { api_key: TMDB_KEY }
      });
      const resolvedId = extRes.data?.imdb_id;
      if (resolvedId) {
        imdbId = resolvedId;
      } else {
        // No IMDb ID from TMDB — fall back to title search
        imdbId = null;
      }
    } catch (e) {
      console.warn("Could not resolve TMDB ID to IMDb ID:", e.message);
      imdbId = null;
    }
  }

  const cacheKey = imdbId || title;
  if (cacheKey && detailsCache.get(cacheKey) && Date.now() - detailsCache.get(cacheKey).timestamp < CACHE_TTL) {
    return detailsCache.get(cacheKey).data;
  }

  try {
    const params = {
      apikey: OMDB_KEY,
      plot: "full",
      type: type === "tv" ? "series" : "movie",
    };
    if (imdbId) params.i = imdbId;
    else if (title) params.t = title;
    else return null;

    const omdbResponse = await omdb.get("/", { params });
    const data = omdbResponse.data;
    if (data.Response === "False") return null;

    // Parallel: fetch TMDB images and cast (unless skipped)
    let tmdbImages = { poster: null, backdrop: null };
    let enrichedCast = [];
    let tmdbVideos = { trailer: null, videos: [] };
    if (data.imdbID) {
      [tmdbImages, enrichedCast, tmdbVideos] = await Promise.all([
        enrichWithTmdbImages(data.imdbID),
        enrichCastWithImages(data.Actors ? data.Actors.split(", ").map(n => ({ name: n, character: "" })) : [], data.imdbID),
        fetchTmdbVideos(data.imdbID, data.Type === "series" ? "tv" : "movie"),
      ]);
    } else {
      enrichedCast = (data.Actors ? data.Actors.split(", ").map(n => ({ name: n, character: "", profile: null })) : []);
      if (data.imdbID) {
        tmdbVideos = await fetchTmdbVideos(data.imdbID, data.Type === "series" ? "tv" : "movie");
      }
    }

    // TMDB art is higher resolution than OMDb's 300px poster, so prefer it.
    const finalPoster = tmdbImages.poster || (data.Poster !== "N/A" ? data.Poster : null);
    const finalBackdrop = tmdbImages.backdrop || null;

    const result = {
      imdbId: data.imdbID,
      type: data.Type === "series" ? "tv" : "movie",
      title: data.Title,
      tagline: "",
      overview: data.Plot || "",
      poster: finalPoster,
      backdrop: finalBackdrop,
      releaseDate: data.Released !== "N/A" ? data.Released : data.Year,
      year: data.Year ? data.Year.slice(0,4) : "",
      runtime: data.Runtime !== "N/A" ? parseInt(data.Runtime) : null,
      status: "",
      language: data.Language ? data.Language.split(",")[0] : "",
      country: data.Country ? data.Country.split(", ") : [],
      genres: data.Genre ? data.Genre.split(", ").map(g => ({ id: g, name: g })) : [],
      omdbRating: data.imdbRating !== "N/A" ? parseFloat(data.imdbRating) : null,
      omdbVotes: data.imdbVotes !== "N/A" ? parseInt(data.imdbVotes.replace(/,/g,"")) : 0,
      awards: data.Awards !== "N/A" ? data.Awards : "",
      boxOffice: data.BoxOffice !== "N/A" ? data.BoxOffice : "",
      totalSeasons: data.totalSeasons ? parseInt(data.totalSeasons) : null,
      cast: enrichedCast,
      directors: data.Director ? data.Director.split(", ") : [],
      writers: data.Writer ? data.Writer.split(", ") : [],
      trailer: tmdbVideos.trailer,
      videos: tmdbVideos.videos,
      externalIds: { imdb_id: data.imdbID },
    };
    if (cacheKey) detailsCache.set(cacheKey, { data: result, timestamp: Date.now() });
    return result;
  } catch (err) {
    console.warn("OMDb fetch failed:", err.message);
    return null;
  }
}

/* ───────────────────────────────────────────────────── */
/* CREATE ENTRY – faster with parallel & cache          */
/* ───────────────────────────────────────────────────── */
router.post("/", auth, actionLimiter, [
  body("title").trim().isLength({ min:1, max:150 }),
  body("rating").isFloat({ min:1, max:10 }),
  body("review").optional().isLength({ max:5000 }),
  body("date").notEmpty(),
  body("type").optional().isIn(["movie","tv"]),
  body("genres").optional().isArray(),
  body("language").optional().isString(),
  body("pov").optional().isBoolean(),
  body("isPublic").optional().isBoolean(),
  body("liked").optional().isBoolean(),
  body("rewatch").optional().isBoolean(),
], validate, async (req, res) => {
  try {
    const { title, rating, review, date, type, genres, language, pov, isPublic, poster, backdrop, tmdbId, liked, rewatch } = req.body;

    // If the frontend sent a tmdbId, resolve it to a real IMDb tt... ID first.
    // Numeric TMDB IDs break the movie page lookup which expects tt... format.
    let resolvedImdbId = null;
    if (tmdbId && /^\d+$/.test(String(tmdbId)) && TMDB_KEY) {
      try {
        const mediaType = type === "tv" ? "tv" : "movie";
        const extRes = await tmdb.get(`/${mediaType}/${tmdbId}/external_ids`, {
          params: { api_key: TMDB_KEY }
        });
        resolvedImdbId = extRes.data?.imdb_id || null;
      } catch (e) {
        console.warn("Could not resolve TMDB ID:", e.message);
      }
    } else if (tmdbId) {
      resolvedImdbId = tmdbId; // already a tt... ID
    }

    // Use resolved IMDb ID to fetch full details (poster, backdrop, genres etc)
    let omdbData = null;
    if (resolvedImdbId) {
      omdbData = await fetchOmdbDetails({ imdbId: resolvedImdbId, title, type });
    } else if (!poster) {
      // No selection or resolution failed — fall back to title search
      omdbData = await fetchOmdbDetails({ title, type });
    }

    const submittedGenres = normalizeGenres(genres);
    const fallbackGenres = normalizeGenres(omdbData?.genres);
    const entry = await Entry.create({
      user: req.user.id,
      tmdbId: resolvedImdbId || omdbData?.imdbId || null,
      title: omdbData?.title?.trim() || title.trim(),
      poster: omdbData?.poster || poster || null,
      backdrop: omdbData?.backdrop || backdrop || null,
      rating: Number(rating),
      review: review?.trim() || "",
      date,
      type: type || "movie",
      genres: submittedGenres.length ? submittedGenres : fallbackGenres,
      language: language || (omdbData?.language || null),
      pov: Boolean(pov),
      isPublic: Boolean(isPublic),
      liked: Boolean(liked),
      rewatch: Boolean(rewatch),
      likes: [],
    });
    const [, removedFromWatchlist] = await Promise.all([
      Activity.create({
        user: req.user.id,
        type: review?.trim() ? "review" : "log",
        entry: entry._id,
        movieTitle: entry.title,
        rating: entry.rating,
      }),
      removeLoggedFilm(req.user.id, { tmdbId: entry.tmdbId, title: entry.title }),
    ]);
    res.status(201).json({ ...entry.toObject(), removedFromWatchlist: removedFromWatchlist > 0 });
  } catch (err) {
    console.error("Create entry failed:", err);
    res.status(500).json({ error: "Failed to save entry" });
  }
});

/* ───────────────────────────────────────────────────── */
/* GET USER ENTRIES (unchanged)                         */
/* ───────────────────────────────────────────────────── */
router.get("/", auth, async (req, res) => {
  try {
    const entries = await Entry.find({ user: req.user.id }).sort({ createdAt: -1 }).lean();
    res.json(entries);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch entries" });
  }
});

router.get("/admin/all", auth, admin, async (req, res) => {
  try {
    const entries = await Entry.find({}).populate("user", "username email").sort({ createdAt: -1 }).lean();
    res.json(entries);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch admin entries" });
  }
});

router.delete("/admin/:id", auth, admin, [param("id").isMongoId()], validate, async (req, res) => {
  try {
    const deleted = await deleteEntryCascade(req.params.id);
    if (!deleted) return res.status(404).json({ error: "Entry not found" });
    res.json({ message: "Entry deleted" });
  } catch (err) {
    res.status(500).json({ error: "Failed to delete entry" });
  }
});

/* ───────────────────────────────────────────────────── */
/* PUBLIC REVIEWS (unchanged)                           */
/* ───────────────────────────────────────────────────── */
router.get("/public", async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Number(req.query.limit) || 12);
    const skip = (page - 1) * limit;
    const query = { isPublic: true };
    const requestedType = String(req.query.type || "").toLowerCase();
    if (requestedType === "movie" || requestedType === "film") query.type = "movie";
    if (requestedType === "tv" || requestedType === "series") query.type = "tv";
    const search = String(req.query.q || "").trim();
    if (search) query.title = containsRegex(search);
    const requestedSort = String(req.query.sort || "recent").toLowerCase();
    let sort = { createdAt: -1 };
    let usePopularitySort = false;
    if (requestedSort === "rating") sort = { rating: -1, createdAt: -1 };
    if (requestedSort === "reviews" || requestedSort === "popular") usePopularitySort = true;
    const total = await Entry.countDocuments(query);
    let posts = [];
    if (usePopularitySort) {
      posts = await Entry.aggregate([
        { $match: query },
        { $addFields: { likeCount: { $size: { $ifNull: ["$likes", []] } } } },
        { $sort: { likeCount: -1, createdAt: -1 } },
        { $skip: skip },
        { $limit: limit },
        { $lookup: { from: "users", localField: "user", foreignField: "_id", as: "user" } },
        { $unwind: { path: "$user", preserveNullAndEmptyArrays: true } },
        { $project: { "user.username": 1, title: 1, tmdbId: 1, poster: 1, backdrop: 1, rating: 1, review: 1, date: 1, type: 1, genres: 1, language: 1, pov: 1, isPublic: 1, likes: 1, createdAt: 1, updatedAt: 1 } },
      ]);
    } else {
      posts = await Entry.find(query).populate("user","username").sort(sort).skip(skip).limit(limit).lean();
    }
    res.json({ posts, pagination: { page, limit, total, pages: Math.ceil(total/limit), hasMore: skip+posts.length < total } });
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch public posts" });
  }
});

/* ───────────────────────────────────────────────────── */
/* MOVIE DETAIL PAGE – uses cached data, no re-fetch if not needed */
/* ───────────────────────────────────────────────────── */
router.get("/movie/:key", async (req, res) => {
  try {
    const key = String(req.params.key || "");
    const titleParam = String(req.query.title || "").trim();
    let query = { isPublic: true };
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(key);
    const isImdbId = /^tt\d+$/i.test(key);
    const isNumericTmdbId = /^\d+$/.test(key);

    if (isObjectId) {
      const singleEntry = await Entry.findById(key).lean();
      if (!singleEntry || !singleEntry.isPublic) return res.status(404).json({ error: "Movie not found" });
      if (singleEntry.tmdbId) query.tmdbId = singleEntry.tmdbId;
      else query.title = singleEntry.title;
    } else if (isImdbId) {
      query.tmdbId = key;
    } else if (isNumericTmdbId && TMDB_KEY) {
      // Numeric TMDB ID — resolve to IMDb ID first, then look up
      try {
        const typeGuess = req.query.type === "tv" ? "tv" : "movie";
        const extRes = await tmdb.get(`/${typeGuess}/${key}/external_ids`, { params: { api_key: TMDB_KEY } });
        const realId = extRes.data?.imdb_id;
        if (realId) {
          query.tmdbId = realId;
        } else {
          // Try TV if movie failed
          const extRes2 = await tmdb.get(`/tv/${key}/external_ids`, { params: { api_key: TMDB_KEY } });
          const realId2 = extRes2.data?.imdb_id;
          if (realId2) query.tmdbId = realId2;
          else if (titleParam) query.title = { $regex: `^${escapeRegex(titleParam)}$`, $options: "i" };
          else return res.status(404).json({ error: "Movie not found" });
        }
      } catch(e) {
        if (titleParam) query.title = { $regex: `^${escapeRegex(titleParam)}$`, $options: "i" };
        else return res.status(404).json({ error: "Movie not found" });
      }
    } else if (titleParam) {
      query.title = { $regex: `^${escapeRegex(titleParam)}$`, $options: "i" };
    } else {
      query.title = { $regex: `^${escapeRegex(decodeURIComponent(key))}$`, $options: "i" };
    }
    
    let posts = await Entry.find(query).populate("user","username").sort({ createdAt: -1 }).lean();
    if (!posts.length && (isImdbId || isObjectId)) {
      const anyEntry = await Entry.findOne({ isPublic: true, tmdbId: key }).lean();
      if (anyEntry) posts = await Entry.find({ isPublic: true, title: anyEntry.title }).populate("user","username").sort({ createdAt: -1 }).lean();
    }
    if (!posts.length) {
      const lookupTitle = titleParam || decodeURIComponent(key);
      const externalDetails = await fetchOmdbDetails({
        imdbId: isImdbId ? key : null,
        title: isImdbId ? null : lookupTitle,
        type: "movie",
      });

      if (!externalDetails) return res.status(404).json({ error: "Movie not found" });

      return res.json({
        movie: {
          id: externalDetails.imdbId || key,
          tmdbId: externalDetails.imdbId || null,
          title: externalDetails.title,
          poster: externalDetails.poster,
          backdrop: externalDetails.backdrop,
          type: externalDetails.type || "movie",
          genres: externalDetails.genres.map(g => g.id),
          genreNames: externalDetails.genres,
          avgRating: "N/A",
          reviewCount: 0,
          likeCount: 0,
          ratingDistribution: buildRatingDistribution([]),
          latestDate: null,
          details: externalDetails,
        },
        reviews: [],
      });
    }
    
    const totalLikes = posts.reduce((sum, e) => sum + (Array.isArray(e.likes) ? e.likes.length : 0), 0);
    const ratingDistribution = buildRatingDistribution(posts);
    const avgRating = posts.reduce((sum, e) => sum + Number(e.rating || 0), 0) / posts.length;
    const bestPoster = posts.find(e => e.poster)?.poster || null;
    const bestBackdrop = posts.find(e => e.backdrop)?.backdrop || null;
    const genreCounts = {};
    posts.forEach(e => (e.genres || []).forEach(g => genreCounts[g] = (genreCounts[g] || 0) + 1));
    const genres = Object.entries(genreCounts).sort((a,b)=>b[1]-a[1]).map(([g])=>g).filter(Boolean);
    
    // Use cached details if available, otherwise fetch fresh
    let omdbDetails = null;
    const cacheHit = posts[0].tmdbId && detailsCache.get(posts[0].tmdbId) && Date.now() - detailsCache.get(posts[0].tmdbId).timestamp < CACHE_TTL;
    if (cacheHit) {
      omdbDetails = detailsCache.get(posts[0].tmdbId).data;
    } else {
      omdbDetails = await fetchOmdbDetails({ imdbId: posts[0].tmdbId, title: posts[0].title, type: posts[0].type });
    }
    
    const mergedDetails = omdbDetails ? {
      ...omdbDetails,
      poster: omdbDetails.poster || bestPoster,
      backdrop: omdbDetails.backdrop || bestBackdrop,
      genres: omdbDetails.genres.length ? omdbDetails.genres : genres.map(g => ({ id: g, name: g })),
    } : {
      imdbId: posts[0].tmdbId,
      title: posts[0].title,
      poster: bestPoster,
      backdrop: bestBackdrop,
      overview: "",
      genres: genres.map(g => ({ id: g, name: g })),
      cast: [],
      directors: [],
      writers: [],
    };
    
    if (posts[0].tmdbId && (omdbDetails?.backdrop || omdbDetails?.poster)) {
      backfillArtwork(posts[0].tmdbId, omdbDetails);
    }

    res.json({
      movie: {
        id: mergedDetails.imdbId || key,
        tmdbId: mergedDetails.imdbId || null,
        title: mergedDetails.title,
        poster: mergedDetails.poster,
        backdrop: mergedDetails.backdrop,
        type: mergedDetails.type || posts[0].type || "movie",
        genres: mergedDetails.genres.map(g => g.id),
        genreNames: mergedDetails.genres,
        avgRating: Number(avgRating.toFixed(1)),
        reviewCount: posts.length,
        likeCount: totalLikes,
        ratingDistribution,
        latestDate: posts[0].date || null,
        details: mergedDetails,
      },
      reviews: posts,
    });
  } catch (err) {
    console.error("Movie detail failed:", err);
    res.status(500).json({ error: "Failed to load movie page" });
  }
});

/* ───────────────────────────────────────────────────── */
/* SINGLE ENTRY, DELETE, LIKE (unchanged)               */
/* ───────────────────────────────────────────────────── */
router.get("/:id", [param("id").isMongoId()], validate, async (req, res) => {
  try {
    const entry = await Entry.findById(req.params.id).populate("user","username").lean();
    if (!entry) return res.status(404).json({ error: "Entry not found" });
    const viewer = await getRequestUser(req);
    if (!canViewEntry(entry, viewer)) return res.status(404).json({ error: "Entry not found" });
    res.json(entry);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch entry" });
  }
});

router.put("/:id", auth, actionLimiter, [
  param("id").isMongoId(),
  body("rating").optional().isFloat({ min: 1, max: 10 }),
  body("review").optional().isString().trim().isLength({ max: 5000 }),
  body("date").optional().notEmpty(),
  body("pov").optional().isBoolean(),
  body("isPublic").optional().isBoolean(),
  body("liked").optional().isBoolean(),
  body("rewatch").optional().isBoolean(),
], validate, async (req, res) => {
  try {
    const updates = {};
    const editableFields = ["rating", "review", "date", "pov", "isPublic", "liked", "rewatch"];

    editableFields.forEach((field) => {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    });

    if (updates.rating !== undefined) updates.rating = Number(updates.rating);
    if (updates.review !== undefined) updates.review = String(updates.review || "").trim();
    if (updates.pov !== undefined) updates.pov = Boolean(updates.pov);
    if (updates.isPublic !== undefined) updates.isPublic = Boolean(updates.isPublic);
    if (updates.liked !== undefined) updates.liked = Boolean(updates.liked);
    if (updates.rewatch !== undefined) updates.rewatch = Boolean(updates.rewatch);

    const entry = await Entry.findOneAndUpdate(
      { _id: req.params.id, user: req.user.id },
      { $set: updates },
      { new: true, runValidators: true }
    ).populate("user", "username").lean();

    if (!entry) return res.status(404).json({ error: "Entry not found" });

    await Activity.updateMany(
      { entry: entry._id, user: req.user.id },
      {
        $set: {
          type: entry.review ? "review" : "log",
          movieTitle: entry.title,
          rating: entry.rating,
        },
      }
    );

    res.json(entry);
  } catch (err) {
    console.error("Update entry failed:", err);
    res.status(500).json({ error: "Failed to update entry" });
  }
});

router.delete("/:id", auth, [param("id").isMongoId()], validate, async (req, res) => {
  try {
    const deleted = await Entry.findOneAndDelete({ _id: req.params.id, user: req.user.id });
    if (!deleted) return res.status(404).json({ error: "Entry not found" });
    await Promise.all([
      Activity.deleteMany({ entry: deleted._id }),
      Comment.deleteMany({ entry: deleted._id }),
    ]);
    res.json({ message: "Entry deleted" });
  } catch (err) {
    res.status(500).json({ error: "Failed to delete entry" });
  }
});

router.post("/:id/like", auth, actionLimiter, [param("id").isMongoId()], validate, async (req, res) => {
  try {
    const userId = req.user.id;
    const entry = await Entry.findById(req.params.id).select("user isPublic likes").lean();
    if (!entry || !canViewEntry(entry, { id: userId, role: req.user.role })) {
      return res.status(404).json({ error: "Entry not found" });
    }
    if (String(entry.user) === userId) return res.status(400).json({ error: "Cannot like your own review" });

    // Atomic toggle: two concurrent clicks can no longer overwrite each other.
    const alreadyLiked = (entry.likes || []).some((id) => String(id) === userId);
    const updated = await Entry.findByIdAndUpdate(
      entry._id,
      alreadyLiked ? { $pull: { likes: userId } } : { $addToSet: { likes: userId } },
      { new: true, projection: { likes: 1 } }
    ).lean();
    if (!updated) return res.status(404).json({ error: "Entry not found" });

    res.json({ likes: updated.likes.length, liked: !alreadyLiked });
  } catch (err) {
    res.status(500).json({ error: "Like failed" });
  }
});

export default router;
