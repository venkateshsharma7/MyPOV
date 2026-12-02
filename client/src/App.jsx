import { lazy, Suspense } from "react"
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom"
import Navbar from "./components/Navbar"
import Splash from "./components/Splash"

// Each page is its own chunk, so the first visit only downloads what it shows.
const Home = lazy(() => import("./pages/Home"))
const Landing = lazy(() => import("./pages/Landing"))
const LogEntry = lazy(() => import("./pages/LogEntry"))
const PostPage = lazy(() => import("./pages/PostPage"))
const POVs = lazy(() => import("./pages/POVs"))
const Dashboard = lazy(() => import("./pages/Dashboard"))
const Admin = lazy(() => import("./pages/Admin"))
const Recommendations = lazy(() => import("./pages/Recommendations"))
const Login = lazy(() => import("./pages/Login"))
const Register = lazy(() => import("./pages/Register"))
const PublicFeed = lazy(() => import("./pages/PublicFeed"))
const Profile = lazy(() => import("./pages/Profile"))
const Activity = lazy(() => import("./pages/Activity"))
const Trending = lazy(() => import("./pages/Trending"))
const MoviePage = lazy(() => import("./pages/MoviePage"))
const AIBot = lazy(() => import("./pages/AIBot"))
const TasteDNA = lazy(() => import("./pages/TasteDNA"))
const Spaces = lazy(() => import("./pages/Spaces"))
const SpaceRoom = lazy(() => import("./pages/SpaceRoom"))
const Diary = lazy(() => import("./pages/Diary"))
const Watchlist = lazy(() => import("./pages/Watchlist"))

function readUser(){
  try{
    return JSON.parse(localStorage.getItem("user") || "null")
  }catch{
    return null
  }
}

export function ProtectedRoute({ children, requireAdmin = false }){
  if(!localStorage.getItem("token")) return <Navigate to="/login" replace />
  if(requireAdmin && readUser()?.role !== "admin") return <Navigate to="/" replace />
  return children
}

/* Signed-in users land on their home feed, everyone else on the landing page. */
function RootRoute(){
  return localStorage.getItem("token") ? <Home /> : <Landing />
}

function PageFallback(){
  return (
    <div role="status" aria-live="polite" style={{ minHeight: "60vh", display: "grid", placeItems: "center", color: "rgba(212,175,55,0.7)", fontFamily: "'DM Mono', monospace", fontSize: 12, letterSpacing: "0.2em" }}>
      LOADING…
    </div>
  )
}

const privateRoute = (element, options) => <ProtectedRoute {...options}>{element}</ProtectedRoute>

export function AppRoutes(){
  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        <Route path="/" element={<RootRoute />} />
        <Route path="/home" element={<Navigate to="/" replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        <Route path="/log" element={privateRoute(<LogEntry />)} />
        <Route path="/diary" element={privateRoute(<Diary />)} />
        <Route path="/watchlist" element={privateRoute(<Watchlist />)} />
        <Route path="/dashboard" element={privateRoute(<Dashboard />)} />
        <Route path="/admin" element={privateRoute(<Admin />, { requireAdmin: true })} />
        <Route path="/recommendations" element={privateRoute(<Recommendations />)} />
        <Route path="/ai" element={privateRoute(<AIBot />)} />
        <Route path="/povs" element={privateRoute(<POVs />)} />
        <Route path="/spaces" element={privateRoute(<Spaces />)} />
        <Route path="/spaces/:id" element={privateRoute(<SpaceRoom />)} />
        <Route path="/taste-dna/:username" element={privateRoute(<TasteDNA />)} />
        <Route path="/activity" element={privateRoute(<Activity />)} />

        <Route path="/post/:id" element={<PostPage />} />
        <Route path="/movie/:key" element={<MoviePage />} />
        <Route path="/public" element={<PublicFeed />} />
        <Route path="/user/:username" element={<Profile />} />
        <Route path="/trending" element={<Trending />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}

function App(){
  return (
    <BrowserRouter>
      <Splash />
      <Navbar />
      <AppRoutes />
    </BrowserRouter>
  )
}

export default App
