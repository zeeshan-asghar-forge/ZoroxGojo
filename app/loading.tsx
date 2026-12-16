export default function Loading() {
  return (
    <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Loading fitness data">
      <div className="glass-card h-52 rounded-3xl" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="glass-card h-72 rounded-3xl" />
        <div className="glass-card h-72 rounded-3xl" />
      </div>
      <div className="glass-card h-56 rounded-3xl" />
    </div>
  );
}
