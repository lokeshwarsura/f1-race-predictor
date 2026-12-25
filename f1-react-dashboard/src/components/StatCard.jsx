export function StatCard({ label, value, sub, icon: Icon, accent = '#e10600' }) {
  return (
    <div className="stat-card" style={{ '--stat-accent': accent }}>
      <div className="stat-top">
        <span className="stat-label">{label}</span>
        {Icon && (
          <div className="stat-icon">
            <Icon size={15} />
          </div>
        )}
      </div>
      <div className="stat-value">{value}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  )
}
