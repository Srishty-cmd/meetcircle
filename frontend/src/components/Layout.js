import { Outlet } from "react-router-dom";
import Navbar from "./Navbar";

// Shell for every page except the landing page.
export default function Layout({ darkMode, onToggleDark }) {
  return (
    <div className="app-shell">
      <div className="global-orb orb-1"></div>
      <div className="global-orb orb-2"></div>
      <div className="global-orb orb-3"></div>
      <Navbar darkMode={darkMode} onToggleDark={onToggleDark} />
      <main className="page-content">
        <Outlet />
      </main>
    </div>
  );
}
