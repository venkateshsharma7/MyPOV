const BASE_URL = import.meta.env.VITE_API_URL || "/api"

/** Clears the stored session. Pages read `token`/`user` from localStorage. */
export function clearSession(){
  localStorage.removeItem("token")
  localStorage.removeItem("user")
}

/**
 * fetch wrapper for the MyPOV API: adds the JWT, parses JSON and turns error
 * responses into thrown Errors. An expired or revoked token (401) signs the user
 * out and sends them to /login instead of leaving every page half-broken.
 */
export async function apiFetch(endpoint, options = {}){
  const token = localStorage.getItem("token")
  const headers = {
    "Content-Type":"application/json",
    ...(options.headers || {}),
  }
  if(token) headers.Authorization = `Bearer ${token}`

  const response = await fetch(`${BASE_URL}${endpoint}`, { ...options, headers })

  let data = {}
  try{
    data = await response.json()
  }catch{
    data = {}
  }

  if(response.status === 401 && token && !endpoint.startsWith("/auth/")){
    clearSession()
    if(typeof window !== "undefined" && window.location.pathname !== "/login"){
      const next = encodeURIComponent(window.location.pathname + window.location.search)
      window.location.assign(`/login?expired=1&next=${next}`)
    }
  }

  if(!response.ok){
    const error = new Error(data.error || data.message || data.errors?.[0]?.msg || "Request failed")
    error.status = response.status
    throw error
  }

  return data
}
