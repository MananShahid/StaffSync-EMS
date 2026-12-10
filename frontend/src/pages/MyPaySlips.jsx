import { useEffect, useState } from "react";
import { Banknote, Download } from "lucide-react";
import api from "../lib/api.js";
import { toastError } from "../lib/helpers.js";
import { useData } from "../context/DataContext.jsx";
import { Spinner, EmptyState } from "../components/ui.jsx";

export default function MyPaySlips() {
  const { toast } = useData();
  const [payrolls, setPayrolls] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    api.get("/api/payroll/me")
      .then((d) => { if (alive) setPayrolls(d.payrolls); })
      .catch((e) => { if (alive) toastError(toast, e); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  if (loading) return <Spinner />;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">My Pay Slips</div>
          <div className="page-desc">Download your monthly salary statements</div>
        </div>
      </div>

      {payrolls.length === 0 ? (
        <EmptyState icon={Banknote} title="No pay slips yet" hint="HR generates pay slips monthly — you'll get a notification" />
      ) : (
        <div className="payslip-grid">
          {payrolls.map((p) => (
            <div className="card" key={p._id}>
              <div className="flex-between">
                <div>
                  <div className="stat-value" style={{ fontSize: 21 }}>{p.period}</div>
                  <div className="small muted">generated {new Date(p.generatedAt).toLocaleDateString()}</div>
                </div>
                <span className="badge badge-success">paid</span>
              </div>
              <div className="mt-2" style={{ display: "grid", gap: 6, fontSize: 13 }}>
                <div className="flex-between"><span className="muted">Base salary</span><b>{p.baseSalary?.toLocaleString()} PKR</b></div>
                <div className="flex-between"><span className="muted">Gross</span><b>{p.grossSalary?.toLocaleString()} PKR</b></div>
                <div className="flex-between"><span className="muted">Deductions</span><b style={{ color: "var(--danger)" }}>−{p.totalDeductions?.toLocaleString()}</b></div>
                <hr style={{ border: "none", borderTop: "1px dashed var(--border)" }} />
                <div className="flex-between"><span style={{ fontWeight: 700 }}>Net salary</span><b style={{ color: "var(--success)", fontSize: 16 }}>{p.netSalary?.toLocaleString()} PKR</b></div>
              </div>
              <a className="btn btn-primary btn-block mt-2" href={p.pdfUrl} target="_blank" rel="noreferrer">
                <Download size={15} /> Download PDF
              </a>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
