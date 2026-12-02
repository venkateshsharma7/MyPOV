import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import logo from "../assets/MyPOV_Logo.png";
import { clearSession } from "../api/client";

function readUser() {
  try {
    return JSON.parse(localStorage.getItem("user") || "null");
  } catch {
    return null;
  }
}

// Primary destinations stay in the bar; account pages live in the avatar menu.
const PRIMARY_SIGNED_IN = [
  { to: "/", label: "Home", end: true },
  { to: "/public", label: "Reviews" },
  { to: "/trending", label: "Trending" },
  { to: "/recommendations", label: "For You" },
  { to: "/diary", label: "Diary" },
  { to: "/watchlist", label: "Watchlist" },
  { to: "/spaces", label: "Spaces" },
];

const PRIMARY_SIGNED_OUT = [
  { to: "/public", label: "Reviews" },
  { to: "/trending", label: "Trending" },
];

function accountLinks(user) {
  const links = [
    { to: `/user/${encodeURIComponent(user.username)}`, label: "Profile" },
    { to: "/dashboard", label: "Stats" },
    { to: `/taste-dna/${encodeURIComponent(user.username)}`, label: "Taste DNA" },
    { to: "/povs", label: "My POVs" },
    { to: "/activity", label: "Activity" },
    { to: "/ai", label: "AI Assistant" },
  ];
  if (user.role === "admin") links.push({ to: "/admin", label: "Admin" });
  return links;
}

const CSS = `
  .nav-shell { position: sticky; top: 0; z-index: 50; background: rgba(7,6,10,0.82); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); border-bottom: 1px solid rgba(212,175,55,0.14); }
  .nav-inner { max-width: 1280px; margin: 0 auto; height: 68px; padding: 0 24px; display: flex; align-items: center; gap: 28px; }
  .nav-links { display: flex; align-items: center; gap: 22px; flex: 1; }
  .nav-link { font-family: 'DM Mono', monospace; font-size: 12px; letter-spacing: 0.12em; text-transform: uppercase; color: #c9c5b8; text-decoration: none; padding: 6px 0; border-bottom: 1px solid transparent; transition: color .15s, border-color .15s; white-space: nowrap; }
  .nav-link:hover { color: #f5f0e8; }
  .nav-link.active { color: #d4af37; border-bottom-color: rgba(212,175,55,0.6); }
  .nav-actions { display: flex; align-items: center; gap: 14px; margin-left: auto; }
  .nav-cta { font-family: 'DM Mono', monospace; font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; text-decoration: none; padding: 8px 16px; border-radius: 999px; background: #d4af37; color: #0a0803; font-weight: 600; transition: background .15s, transform .15s; white-space: nowrap; }
  .nav-cta:hover { background: #e6c24a; transform: translateY(-1px); }
  .nav-ghost { font-family: 'DM Mono', monospace; font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; text-decoration: none; color: #e2e0d4; padding: 8px 4px; }
  .nav-ghost:hover { color: #d4af37; }
  .nav-avatar { width: 36px; height: 36px; border-radius: 50%; border: 1px solid rgba(212,175,55,0.5); background: linear-gradient(135deg,#d4af37,#8a6d1a); color: #0a0803; font-family: 'Cinzel', serif; font-weight: 600; font-size: 15px; cursor: pointer; display: grid; place-items: center; }
  .nav-avatar:focus-visible, .nav-link:focus-visible, .nav-cta:focus-visible, .nav-burger:focus-visible { outline: 2px solid #d4af37; outline-offset: 3px; }
  .nav-menu { position: absolute; right: 0; top: calc(100% + 10px); min-width: 210px; background: #0d0b07; border: 1px solid rgba(212,175,55,0.2); border-radius: 12px; padding: 6px; box-shadow: 0 18px 40px rgba(0,0,0,0.5); }
  .nav-menu-head { padding: 10px 12px 8px; font-family: 'DM Mono', monospace; font-size: 11px; color: rgba(212,175,55,0.75); border-bottom: 1px solid rgba(212,175,55,0.12); margin-bottom: 4px; }
  .nav-menu a, .nav-menu button { display: block; width: 100%; text-align: left; padding: 9px 12px; border-radius: 8px; font-size: 14px; color: #e2e0d4; text-decoration: none; background: none; border: 0; cursor: pointer; }
  .nav-menu a:hover, .nav-menu button:hover { background: rgba(212,175,55,0.1); color: #f5f0e8; }
  .nav-menu hr { border: 0; border-top: 1px solid rgba(212,175,55,0.12); margin: 4px 0; }
  .nav-burger { display: none; margin-left: auto; background: none; border: 1px solid rgba(212,175,55,0.35); border-radius: 8px; color: #d4af37; padding: 7px 12px; font-family: 'DM Mono', monospace; font-size: 11px; letter-spacing: 0.12em; cursor: pointer; }
  .nav-mobile { display: none; }
  @media (max-width: 1080px) {
    .nav-links, .nav-actions { display: none; }
    .nav-burger { display: inline-block; }
    .nav-mobile { display: flex; flex-direction: column; gap: 2px; padding: 8px 24px 18px; border-top: 1px solid rgba(212,175,55,0.12); }
    .nav-mobile a, .nav-mobile button { font-family: 'DM Mono', monospace; font-size: 12px; letter-spacing: 0.12em; text-transform: uppercase; color: #e2e0d4; text-decoration: none; padding: 10px 0; background: none; border: 0; text-align: left; cursor: pointer; }
    .nav-mobile a.active { color: #d4af37; }
  }
`;

function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const [user, setUser] = useState(readUser);
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuRef = useRef(null);
  const signedIn = Boolean(localStorage.getItem("token")) && Boolean(user);

  // Stay in sync with login/logout in this tab ("userDataChanged") and other tabs ("storage").
  useEffect(() => {
    const sync = () => setUser(readUser());
    window.addEventListener("storage", sync);
    window.addEventListener("userDataChanged", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("userDataChanged", sync);
    };
  }, []);

  // Close menus on navigation (state adjusted during render, no extra effect pass).
  const [lastPath, setLastPath] = useState(location.pathname);
  if (lastPath !== location.pathname) {
    setLastPath(location.pathname);
    setMenuOpen(false);
    setMobileOpen(false);
  }

  // Close the account menu on outside click or Escape.
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onClick = (e) => { if (!menuRef.current?.contains(e.target)) setMenuOpen(false); };
    const onKey = (e) => { if (e.key === "Escape") setMenuOpen(false); };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  function signOut() {
    clearSession();
    setUser(null);
    window.dispatchEvent(new CustomEvent("userDataChanged"));
    navigate("/login");
  }

  const primary = signedIn ? PRIMARY_SIGNED_IN : PRIMARY_SIGNED_OUT;
  const navClass = ({ isActive }) => `nav-link${isActive ? " active" : ""}`;

  return (
    <header className="nav-shell">
      <style>{CSS}</style>
      <div className="nav-inner">
        <Link to="/" aria-label="MyPOV home" style={{ display: "flex", alignItems: "center" }}>
          <img src={logo} alt="MyPOV" style={{ height: 46, width: "auto" }} />
        </Link>

        <nav className="nav-links" aria-label="Main">
          {primary.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={navClass}>
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="nav-actions">
          {signedIn ? (
            <>
              <Link to="/log" className="nav-cta">+ Log</Link>
              <div ref={menuRef} style={{ position: "relative" }}>
                <button
                  type="button"
                  className="nav-avatar"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  aria-label={`Account menu for ${user.username}`}
                  onClick={() => setMenuOpen((open) => !open)}
                >
                  {user.username?.charAt(0).toUpperCase()}
                </button>
                {menuOpen && (
                  <div className="nav-menu" role="menu">
                    <div className="nav-menu-head">@{user.username}</div>
                    {accountLinks(user).map((item) => (
                      <Link key={item.to} to={item.to} role="menuitem">{item.label}</Link>
                    ))}
                    <hr />
                    <button type="button" role="menuitem" onClick={signOut}>Sign out</button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <Link to="/login" className="nav-ghost">Sign in</Link>
              <Link to="/register" className="nav-cta">Join</Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="nav-burger"
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav"
          onClick={() => setMobileOpen((open) => !open)}
        >
          {mobileOpen ? "Close" : "Menu"}
        </button>
      </div>

      {mobileOpen && (
        <nav id="mobile-nav" className="nav-mobile" aria-label="Mobile">
          {primary.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => (isActive ? "active" : "")}>
              {item.label}
            </NavLink>
          ))}
          {signedIn ? (
            <>
              <NavLink to="/log">+ Log a film</NavLink>
              {accountLinks(user).map((item) => (
                <NavLink key={item.to} to={item.to}>{item.label}</NavLink>
              ))}
              <button type="button" onClick={signOut}>Sign out</button>
            </>
          ) : (
            <>
              <NavLink to="/login">Sign in</NavLink>
              <NavLink to="/register">Join</NavLink>
            </>
          )}
        </nav>
      )}
    </header>
  );
}

export default Navbar;
