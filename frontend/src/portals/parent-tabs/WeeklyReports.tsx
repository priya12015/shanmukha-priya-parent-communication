import { useState, useEffect } from 'react';
import { api } from '@/services/api';
import { FileText, Download } from 'lucide-react';

export default function WeeklyReports({ studentId }: { studentId: string }) {
  const [reports, setReports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!studentId) return;
    setLoading(true);
    api.get(`/api/parent/weekly-reports/${studentId}`)
      .then(res => setReports(res.data.data.reports))
      .catch(err => console.error(err))
      .finally(() => setLoading(false));
  }, [studentId]);

  const downloadPDF = (id: string) => {
    // Navigate directly to the backend PDF stream route with credentials
    const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';
    window.open(`${API_BASE_URL}/api/parent/weekly-reports/pdf/${id}`, '_blank');
  };

  if (loading) return <div className="dashboard-panel">Loading Weekly Reports...</div>;

  if (!reports.length) {
    return (
      <div className="dashboard-panel" style={{ textAlign: 'center', padding: '3rem' }}>
        <FileText size={40} style={{ margin: '0 auto', color: '#94a3b8' }} />
        <h3 style={{ marginTop: '1rem', color: '#475569' }}>No Weekly Reports Yet</h3>
        <p style={{ color: '#64748b', fontSize: '0.9rem' }}>Comprehensive progress reports are generated every Sunday.</p>
      </div>
    );
  }

  return (
    <div className="dashboard-panel">
      <h3 className="panel-title" style={{ marginBottom: '1.5rem' }}>Weekly Progress Reports</h3>
      
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        {reports.map((report) => (
          <div key={report.id} style={{
            background: 'var(--portal-bg)',
            border: '1px solid var(--portal-border)',
            borderRadius: '12px',
            padding: '1.5rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}>
            <div>
              <div style={{ fontSize: '0.85rem', color: 'var(--portal-brand)', fontWeight: 600, marginBottom: '0.25rem' }}>
                Week {report.weekNumber}
              </div>
              <h4 style={{ fontSize: '1.1rem', color: 'var(--portal-text-primary)', margin: 0 }}>
                {report.weekLabel}
              </h4>
              <p style={{ fontSize: '0.9rem', color: '#64748b', marginTop: '0.5rem', margin: 0 }}>
                Generated on {new Date(report.generatedAt).toLocaleDateString('en-IN', { weekday: 'long', month: 'long', day: 'numeric' })}
              </p>
            </div>
            
            <button 
              className="btn btn-outline" 
              onClick={() => downloadPDF(report.id)}
              style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
            >
              <Download size={16} />
              Download PDF
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
