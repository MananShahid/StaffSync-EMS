import { useData } from "../context/DataContext.jsx";

export default function Toasts() {
  const { toasts } = useData();
  return (
    <div className="toast-stack">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast-${t.type}`}>{t.message}</div>
      ))}
    </div>
  );
}
