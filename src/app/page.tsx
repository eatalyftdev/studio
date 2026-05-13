'use client';

import React from 'react';
import Link from 'next/link';
import { ROLE_REGISTRY } from '@/config/roles';
import { motion } from 'framer-motion';
import '@/styles/home-redesign.css';

export default function Home() {
  return (
    <div className="home-root">
      {/* Navigation */}
      <nav className="home-nav">
        <div className="nav-container">
          <div className="logo">EataLyft<span>.</span></div>
          <div className="nav-links">
            <a href="#services">Services</a>
            <a href="#portals">Portals</a>
            <Link href="/login" className="nav-btn-login">Sign In</Link>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="hero-modern">
        <div className="hero-content">
          <motion.div 
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
          >
            <h1 className="hero-title">
              One App.<br/>
              <span>Infinite Moves.</span>
            </h1>
            <p className="hero-subtitle">
              The premier ecosystem for ride-hailing, gourmet delivery, 
              and professional services in Cameroon.
            </p>
            <div className="hero-actions">
              <Link href="/login" className="btn-primary">Get Started</Link>
              <a href="#services" className="btn-secondary">Explore Services</a>
            </div>
          </motion.div>
        </div>
        
        {/* Abstract background elements */}
        <div className="hero-glow"></div>
        <div className="hero-shapes">
          <div className="shape shape-1"></div>
          <div className="shape shape-2"></div>
        </div>
      </section>

      {/* Portal Grid — Phase 1 Highlight */}
      <section id="portals" className="portal-section">
        <div className="section-header">
          <h2 className="section-title">EataLyft Ecosystem Portals</h2>
          <p className="section-desc">Dedicated experiences for every role in our network.</p>
        </div>

        <div className="portal-grid">
          {Object.values(ROLE_REGISTRY).filter(r => r.key !== 'user').map((role) => (
            <a 
              key={role.key} 
              href={buildRoleUrl(role)}
              className="portal-card"
              style={{ '--accent': role.theme_accent } as any}
            >
              <div className="card-icon">{role.logo_icon}</div>
              <h3 className="card-title">{role.label}</h3>
              <p className="card-desc">Access the {role.label} dashboard and tools.</p>
              <div className="card-arrow">→</div>
            </a>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="home-footer">
        <div className="footer-container">
          <div className="footer-brand">
            <div className="logo">EataLyft<span>.</span></div>
            <p>© 2024 EataLyft Inc. Cameroon's Leading Super App.</p>
          </div>
          <div className="footer-links">
            <a href="/terms">Terms</a>
            <a href="/privacy">Privacy</a>
            <a href="/contact">Support</a>
          </div>
        </div>
      </footer>
    </div>
  );
}

function buildRoleUrl(role: any): string {
  const apex = process.env.NEXT_PUBLIC_APEX_DOMAIN || 'eatalyft.cm';
  if (role.subdomain) {
    return `https://${role.subdomain}.${apex}${role.login_path}`;
  }
  return role.login_path;
}
