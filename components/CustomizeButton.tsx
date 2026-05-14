'use client'

export default function CustomizeButton() {
  const handleClick = () => {
    const guestbook = document.getElementById('guestbook-section')
    if (guestbook) {
      guestbook.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  return (
    <button
      onClick={handleClick}
      className="fixed left-4 top-1/2 -translate-y-1/2 z-40 hidden lg:flex flex-col items-center gap-1 px-4 py-5 rounded-full bg-gradient-to-b from-fg-gold to-yellow-600 text-fg-bg shadow-lg shadow-fg-gold/30 hover:shadow-xl hover:shadow-fg-gold/50 hover:scale-105 transition-all active:scale-95 group"
      title="我要叭叭两句"
    >
      <span className="text-2xl group-hover:scale-110 transition-transform">💬</span>
      <span className="text-sm font-extrabold leading-tight" style={{ writingMode: 'vertical-rl', letterSpacing: '0.15em' }}>我要叭叭两句</span>
    </button>
  )
}
