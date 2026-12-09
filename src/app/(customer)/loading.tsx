export default function Loading() {
  return (
    <div className="space-y-4 py-10" aria-busy aria-label="Chargement">
      <div className="skeleton h-10 w-2/3 rounded-full" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="skeleton aspect-[3/4] rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
