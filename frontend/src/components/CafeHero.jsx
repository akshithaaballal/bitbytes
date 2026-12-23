import React from 'react';
import './CafeHero.css';

const bites = [
  { tag: 'SYSTEMS', title: 'What actually happens\nwhen you type a URL?', meta: '4 slides · 3 min read', tone: 'mint', code: 'DNS → TCP → TLS → HTTP' },
  { tag: 'AI / ML', title: 'Transformers, without\nthe mystery', meta: '5 slides · 4 min read', tone: 'peach', code: 'Attention(Q, K, V)' },
  { tag: 'SECURITY', title: 'The tiny check that\nblocks a big attack', meta: '3 slides · 2 min read', tone: 'lilac', code: 'if (!verified) reject();' },
];

export default function CafeHero({ currentUser, onOpenAuth }) {
  return (
    <section className="cafe-hero" aria-labelledby="cafe-hero-title">
      <div className="cafe-hero-grain" aria-hidden="true" />
      <header className="cafe-nav">
        <a className="cafe-brand" href="#" aria-label="Chai and Bytes home">
          <span className="cafe-brand-mark">b<span>.</span></span>
          <span>chai <i>&</i> bytes</span>
        </a>
        <div className="cafe-nav-right">
          <span className="cafe-open-note"><span /> YOUR DAILY KNOWLEDGE BREAK</span>
          <button className="cafe-login" onClick={onOpenAuth}>{currentUser ? 'Your account' : 'Log in / Sign up'} <span>↗</span></button>
        </div>
      </header>

      <div className="cafe-hero-inner">
        <div className="cafe-copy">
          <div className="cafe-eyebrow"><span>☕</span> A LITTLE CHAI. A LOT OF BRAIN.</div>
          <h1 id="cafe-hero-title">Scroll less<br /> <em>empty.</em><br />Scroll more <span>brilliant.</span></h1>
          <p className="cafe-description">Your favourite kind of rabbit hole, except you come out knowing how systems work. Tiny, researched tech lessons. One satisfying swipe at a time.</p>
          <div className="cafe-actions">
            <a className="cafe-primary" href="#latest-bites">Take a little scroll <span>↓</span></a>
            <span className="cafe-free-note">FREE TO READ · NO ACCOUNT NEEDED</span>
          </div>
          <div className="cafe-proof"><span className="cafe-proof-icon">✳</span><span><b>Real engineering, made snackable.</b><small>3–5 slides · Clear concepts · Sources included</small></span></div>
        </div>

        <div className="cafe-stage" aria-label="Preview of bite-sized lessons">
          <div className="cafe-orbit orbit-one" /><div className="cafe-orbit orbit-two" />
          <div className="cafe-steam steam-one" /><div className="cafe-steam steam-two" />
          <div className="cafe-cup-shadow" />
          <div className="cafe-cup"><div className="cafe-cup-handle" /><div className="cafe-cup-top"><span>☕</span></div><div className="cafe-cup-body"><b>chai</b><small>break time</small></div></div>
          <div className="cafe-coaster" />
          {bites.map((bite, index) => <article className={`cafe-bite bite-${index + 1} ${bite.tone}`} key={bite.tag}>
            <div className="bite-top"><span>{bite.tag}</span><span>0{index + 1} / 03</span></div>
            <h3>{bite.title.split('\n').map((line, i) => <React.Fragment key={line}>{i > 0 && <br />}{line}</React.Fragment>)}</h3>
            <div className="bite-code">{bite.code}</div>
            <div className="bite-bottom"><span>{bite.meta}</span><span>↗</span></div>
          </article>)}
          <div className="cafe-sticker"><span>GOOD<br />SCROLLS<br />ONLY</span><b>✳</b></div>
          <div className="cafe-stage-caption"><span>THE FEED, BUT MAKE IT</span><b>WORTH YOUR TIME.</b></div>
        </div>
      </div>
      <footer className="cafe-footer"><span>MADE FOR CURIOUS MINDS</span><span>LESS DOOM. MORE DOING. <b>✳</b></span><span>SCROLL WITH INTENTION ↘</span></footer>
    </section>
  );
}
