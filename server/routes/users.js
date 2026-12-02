import express from "express"

import jwt from "jsonwebtoken"

import User from "../models/User.js"

import Entry from "../models/Entry.js"

import auth from "../middleware/auth.js"

import { buildTasteProfile } from "../services/recommendationEngine.js"

const router = express.Router()



/* Reads the viewer's id from an optional Bearer token (profile pages are public). */
function getViewerId(req){
  const header = req.headers.authorization
  if(!header || !header.startsWith("Bearer ")) return null
  try{
    return jwt.verify(header.split(" ")[1], process.env.JWT_SECRET).id
  }catch{
    return null
  }
}

/* Profile stats computed in MongoDB over ALL public entries (not just the 50 listed). */
export async function getProfileStats(userId){
  const yearStart = `${new Date().getFullYear()}-01-01`
  const [result] = await Entry.aggregate([
    { $match: { user: userId, isPublic: true } },
    { $facet: {
      totals: [{ $group: {
        _id: null,
        films: { $sum: 1 },
        avgRating: { $avg: "$rating" },
        reviews: { $sum: { $cond: [{ $gt: [{ $strLenCP: { $ifNull: ["$review", ""] } }, 0] }, 1, 0] } },
        thisYear: { $sum: { $cond: [{ $gte: ["$date", yearStart] }, 1, 0] } },
        hearts: { $sum: { $cond: ["$liked", 1, 0] } },
      } }],
      distribution: [
        { $group: { _id: { $round: ["$rating", 0] }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ],
      topGenres: [
        { $unwind: "$genres" },
        { $group: { _id: "$genres", count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
        { $limit: 5 },
      ],
    } },
  ])

  const totals = result?.totals?.[0] || {}
  const distribution = Array.from({ length: 10 }, (_, i) => {
    const bucket = result?.distribution?.find((d) => d._id === i + 1)
    return { rating: i + 1, count: bucket?.count || 0 }
  })

  return {
    totalReviews: totals.films || 0,
    films: totals.films || 0,
    writtenReviews: totals.reviews || 0,
    thisYear: totals.thisYear || 0,
    hearts: totals.hearts || 0,
    avgRating: totals.avgRating ? Number(totals.avgRating.toFixed(1)) : 0,
    distribution,
    topGenres: (result?.topGenres || []).map((g) => ({ genre: g._id, count: g.count })),
  }
}

/* SET TOP-4 FAVOURITE FILMS (must be registered before "/:username" routes) */
router.put("/me/favorites", auth, async (req, res) => {
  try{
    const list = Array.isArray(req.body?.favorites) ? req.body.favorites : null
    if(!list || list.length > 4){
      return res.status(400).json({ error: "favorites must be an array of up to 4 films" })
    }
    const favorites = []
    for(const film of list){
      const title = String(film?.title || "").trim().slice(0, 200)
      if(!title) return res.status(400).json({ error: "Each favourite needs a title" })
      const tmdbId = film?.tmdbId ? String(film.tmdbId).slice(0, 32) : null
      if(favorites.some((f) => (tmdbId && f.tmdbId === tmdbId) || f.title === title)) continue
      favorites.push({ title, tmdbId, poster: film?.poster ? String(film.poster).slice(0, 500) : null })
    }
    const user = await User.findByIdAndUpdate(
      req.user.id,
      { $set: { favorites } },
      { new: true, runValidators: true, projection: { favorites: 1 } }
    ).lean()
    if(!user) return res.status(404).json({ error: "User not found" })
    res.json({ favorites: user.favorites })
  }catch(err){
    console.error("Update favourites failed:", err)
    res.status(500).json({ error: "Failed to update favourites" })
  }
})

/* USER PROFILE */
router.get("/:username", async (req, res) => {
  try{
    const user = await User.findOne({ username: String(req.params.username).trim() })
      .select("username createdAt followers following favorites")
      .lean()
    if(!user) return res.status(404).json({ error: "User not found" })

    const [reviews, stats] = await Promise.all([
      Entry.find({ user: user._id, isPublic: true })
        .populate("user", "username")
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
      getProfileStats(user._id),
    ])

    const viewerId = getViewerId(req)
    const isFollowing = Boolean(viewerId) && (user.followers || []).some((id) => String(id) === String(viewerId))

    res.json({
      user: {
        username: user.username,
        createdAt: user.createdAt,
        followers: (user.followers || []).length,
        following: (user.following || []).length,
        favorites: user.favorites || [],
      },
      stats,
      reviews,
      isFollowing,
    })
  }catch(err){
    console.error("Profile fetch failed:", err)
    res.status(500).json({ error: "Profile fetch failed" })
  }
})

/* FOLLOW / UNFOLLOW — atomic $addToSet / $pull on both users */
router.post("/:username/follow", auth, async (req, res) => {
  try{
    const target = await User.findOne({ username: String(req.params.username).trim() }).select("_id followers").lean()
    if(!target) return res.status(404).json({ error: "User not found" })
    if(String(target._id) === req.user.id) return res.status(400).json({ error: "Cannot follow yourself" })

    const alreadyFollowing = (target.followers || []).some((id) => String(id) === req.user.id)
    const op = alreadyFollowing ? "$pull" : "$addToSet"

    const [, updatedTarget] = await Promise.all([
      User.updateOne({ _id: req.user.id }, { [op]: { following: target._id } }),
      User.findByIdAndUpdate(target._id, { [op]: { followers: req.user.id } }, { new: true, projection: { followers: 1 } }).lean(),
    ])

    res.json({
      following: !alreadyFollowing,
      followersCount: (updatedTarget?.followers || []).length,
    })
  }catch(err){
    console.error("Follow failed:", err)
    res.status(500).json({ error: "Follow failed" })
  }
})

/* TASTE DNA / PERSONALITY PROFILE */

router.get(

"/:username/taste-dna",

auth,

async(req,res)=>{

try{

const username =

req.params.username.trim()



/* FIND USER */

const user = await User.findOne({

username

})

.lean()



if(!user){

return res.status(404).json({

error:"User not found"

})

}

const canViewPrivateTaste =
req.user.role === "admin" ||
user._id.toString() === req.user.id

if(!canViewPrivateTaste){

return res.status(403).json({

error:"You can only view your own private Taste DNA"

})

}



/* GET ALL ENTRIES (PUBLIC & PRIVATE) */

const entries = await Entry.find({

user:user._id

})

.lean()



/* BUILD TASTE PROFILE */

const tasteProfile =

buildTasteProfile(entries)



/* PROCESS GENRES */

const genreArray = Object

.entries(tasteProfile.genreScore)

.map(([genre,score])=>({

name:genre,

score

}))

.sort((a,b)=>

b.score - a.score

)

.slice(0,10)



/* TOTAL GENRE SCORE */

const totalGenreScore =

genreArray.reduce(

(sum,g)=>sum + g.score,

0

)



/* CALCULATE PERCENTAGES */

const genrePercentages =

genreArray.map(g=>({

name:g.name,

percentage:

totalGenreScore > 0

? Math.round(

(g.score/totalGenreScore)*100

)

: 0,

score:g.score

}))



/* PROCESS KEYWORDS */

const keywordArray = Object

.entries(

tasteProfile.keywordScore

)

.map(([keyword,score])=>({

name:keyword,

score

}))

.sort((a,b)=>

b.score - a.score

)

.slice(0,15)



/* TOTAL KEYWORD SCORE */

const totalKeywordScore =

keywordArray.reduce(

(sum,k)=>sum + k.score,

0

)



/* CALCULATE PERCENTAGES */

const keywordPercentages =

keywordArray.map(k=>({

name:k.name,

percentage:

totalKeywordScore > 0

? Math.round(

(k.score/totalKeywordScore)*100

)

: 0,

score:k.score

}))



res.json({

username:user.username,

genreProfile:genrePercentages,

keywordProfile:keywordPercentages,

totalEntries:entries.length,

stats:{

avgRating:entries.length

? (

entries.reduce(

(sum,e)=>

sum + (e.rating || 0),

0

)/

entries.length

).toFixed(1)

: 0

}

})

}catch(err){

console.error(

"Taste DNA fetch failed:",

err

)



res.status(500).json({

error:"Taste DNA fetch failed"

})

}

}

)



export default router
