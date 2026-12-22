import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { isStaff } from '../utils/format';
import './HomeIntro.css';

function HomeIntro() {
  const navigate = useNavigate();
  const { user } = useAuth();

  return (
    <div className="home">
      <header className="home-header">
        <p className="home-eyebrow">MeetCircle</p>
        <h1 className="home-heading">{user ? `Welcome, ${user.name}` : 'Home'}</h1>
      </header>

      <section className="home-description-box glass-card" aria-label="About MeetCircle">
        <p className="home-description-text">
          MeetCircle is a smart platform that connects people through events,
          hackathons, and collaborations. Discover opportunities, build teams,
          and bring your ideas to life — all in one place.
        </p>
      </section>

      <div className="home-buttons">
        {!user && (
          <>
            <button type="button" className="home-btn home-btn-create" onClick={() => navigate('/login?mode=register')}>
              Create an account
            </button>
            <button type="button" className="home-btn home-btn-dashboard" onClick={() => navigate('/login')}>
              Login
            </button>
          </>
        )}
        {user && isStaff(user) && (
          <>
            <button type="button" className="home-btn home-btn-create" onClick={() => navigate('/create')}>
              Create Event
            </button>
            <button type="button" className="home-btn home-btn-dashboard" onClick={() => navigate('/dashboard')}>
              View Dashboard
            </button>
          </>
        )}
        {user && !isStaff(user) && (
          <>
            <button type="button" className="home-btn home-btn-create" onClick={() => navigate('/my-events')}>
              My Events
            </button>
            <button type="button" className="home-btn home-btn-dashboard" onClick={() => navigate('/chatbox')}>
              Open Chat
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export default HomeIntro;
