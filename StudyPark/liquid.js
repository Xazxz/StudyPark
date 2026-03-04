/* =====================================================
   StudyPark — liquid.js
   Liquid Glass Ripple + Cursor Glow Effects
   ===================================================== */

(function () {
    // ── Cursor Glow ──────────────────────────────────────
    const glow = document.createElement('div');
    glow.style.cssText = `
    position: fixed;
    width: 300px; height: 300px;
    border-radius: 50%;
    background: radial-gradient(circle,
      rgba(125,243,200,0.06) 0%,
      rgba(91,127,255,0.04) 40%,
      transparent 70%);
    pointer-events: none;
    z-index: 5;
    transform: translate(-50%, -50%);
    transition: opacity 0.3s;
    mix-blend-mode: screen;
  `;
    document.body.appendChild(glow);

    let glowX = window.innerWidth / 2, glowY = window.innerHeight / 2;
    let curX = glowX, curY = glowY;

    document.addEventListener('mousemove', (e) => {
        glowX = e.clientX; glowY = e.clientY;
    });

    function animGlow() {
        curX += (glowX - curX) * 0.08;
        curY += (glowY - curY) * 0.08;
        glow.style.left = curX + 'px';
        glow.style.top = curY + 'px';
        requestAnimationFrame(animGlow);
    }
    animGlow();

    // ── Liquid Glass Ripple on Click ──────────────────────
    document.addEventListener('click', (e) => {
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

        const ripple = document.createElement('div');
        ripple.style.cssText = `
      position: fixed;
      left: ${e.clientX}px;
      top: ${e.clientY}px;
      width: 0; height: 0;
      border-radius: 50%;
      background: transparent;
      border: 1.5px solid rgba(125,243,200,0.5);
      pointer-events: none;
      z-index: 6;
      transform: translate(-50%, -50%);
      animation: liquidRipple 0.8s cubic-bezier(0.2, 0.8, 0.6, 1) forwards;
    `;
        document.body.appendChild(ripple);
        ripple.addEventListener('animationend', () => ripple.remove());
    });

    // ── Inject ripple keyframe ────────────────────────────
    const style = document.createElement('style');
    style.textContent = `
    @keyframes liquidRipple {
      0%   { width: 0; height: 0; opacity: 1; border-color: rgba(125,243,200,0.6); }
      50%  { border-color: rgba(91,127,255,0.4); }
      100% { width: 180px; height: 180px; opacity: 0; border-color: rgba(191,127,255,0.0); }
    }

    @keyframes glassPulse {
      0%,100% { box-shadow: 0 0 0 0 rgba(125,243,200,0.08); }
      50%      { box-shadow: 0 0 0 8px rgba(125,243,200,0); }
    }

    .glass-card:hover {
      animation: glassPulse 2s ease infinite;
    }
  `;
    document.head.appendChild(style);

    // ── Glass card tilt on mousemove (delegated) ─────────
    document.addEventListener('mousemove', (e) => {
        const card = e.target.closest('.glass-card');
        if (!card) return;
        const rect = card.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = (e.clientX - cx) / rect.width * 6;
        const dy = (e.clientY - cy) / rect.height * -6;
        card.style.transform = `perspective(800px) rotateX(${dy}deg) rotateY(${dx}deg)`;
    });
    document.addEventListener('mouseleave', (e) => {
        const card = e.target.closest('.glass-card');
        if (card) card.style.transform = '';
    }, true);

    // ── Staggered entrance animation for landing ──────────
    function staggerEntrance() {
        const elements = document.querySelectorAll('#screen-landing .logo-wrap, #screen-landing .hero-section, #screen-landing .upload-zone, #screen-landing .settings-row, #screen-landing .cta-btn, #screen-landing .features-row');
        elements.forEach((el, i) => {
            el.style.opacity = '0';
            el.style.transform = 'translateY(20px)';
            el.style.transition = `opacity 0.6s ease ${i * 0.08}s, transform 0.6s ease ${i * 0.08}s`;
            setTimeout(() => {
                el.style.opacity = '1';
                el.style.transform = 'translateY(0)';
            }, 50 + i * 80);
        });
    }

    // Run after a short delay for screen transition
    setTimeout(staggerEntrance, 150);
})();
