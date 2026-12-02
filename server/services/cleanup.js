import mongoose from "mongoose"
import User from "../models/User.js"
import Entry from "../models/Entry.js"
import Activity from "../models/Activity.js"
import Comment from "../models/Comment.js"
import Watchlist from "../models/Watchlist.js"

/** Deletes one entry plus the activity rows and comments that point at it. */
export async function deleteEntryCascade(entryId) {
  const deleted = await Entry.findByIdAndDelete(entryId)
  if (!deleted) return null
  await Promise.all([
    Activity.deleteMany({ entry: deleted._id }),
    Comment.deleteMany({ entry: deleted._id }),
  ])
  return deleted
}

/** Deletes a user and everything they own, and removes them from other users' follow lists. */
export async function deleteUserCascade(userId) {
  if (!mongoose.isValidObjectId(userId)) return null
  const deleted = await User.findByIdAndDelete(userId)
  if (!deleted) return null
  const entryIds = await Entry.find({ user: deleted._id }).distinct("_id")
  await Promise.all([
    Entry.deleteMany({ user: deleted._id }),
    Activity.deleteMany({ $or: [{ user: deleted._id }, { entry: { $in: entryIds } }] }),
    Comment.deleteMany({ $or: [{ user: deleted._id }, { entry: { $in: entryIds } }] }),
    Watchlist.deleteMany({ user: deleted._id }),
    Entry.updateMany({ likes: deleted._id }, { $pull: { likes: deleted._id } }),
    User.updateMany(
      { $or: [{ followers: deleted._id }, { following: deleted._id }] },
      { $pull: { followers: deleted._id, following: deleted._id } }
    ),
  ])
  return deleted
}
