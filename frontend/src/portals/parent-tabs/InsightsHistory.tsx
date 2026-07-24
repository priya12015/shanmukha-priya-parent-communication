import { useState, useEffect } from 'react';
import { api } from '@/services/api';
import { LineChart, Calendar } from 'lucide-react';

export default function InsightsHistory({ studentId }: { studentId: string }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [month, setMonth] = useState(''); // empty = let backend default to current

  useEffect(() => {
    if (!studentId) return;
    setLoading(true);
    
    const url = month 
      ? `/api/parent/insights-history/${studentId}?month=${month}`
      : `/api/parent/insights-history/${studentId}`;

    api.get(url)
      .then(res => {
        setData(res.data.data);
        if (!month && res.data.data.month) {
          setMonth(res.data.data.month);
        }
      })
      .catch(err => console.error(err))
      .finally(() => setLoading(false));
  }, [studentId, month]);

  if (loading && !data) return <div className="dashboard-panel">Loading Insights History...</div>;

  return (
    <div className="dashboard-panel">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <h3 className="panel-title" style={{ margin: 0 }}>Historical AI Insights</h3>
        
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Calendar size={18} color="#64748b" />
          <select 
            value={month} 
            onChange={e => setMonth(e.target.value)}
            style={{
              padding: '0.5rem 1rem',
              borderRadius: '8px',
              border: '1px solid #e2e8f0',
              outline: 'none',
              background: 'white'
            }}
          >
            {data?.availableMonths?.map((m: string) => (
              <option key={m} value={m}>
                {new Date(`${m}-01`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
              </option>
            ))}
          </select>
        </div>
      </div>
      
      {!data?.insights || Object.keys(data.insights).length === 0 ? (
        <div style={{ textAlign: 'center', padding: '3rem' }}>
          <LineChart size={40} style={{ margin: '0 auto', color: '#94a3b8' }} />
          <h3 style={{ marginTop: '1rem', color: '#475569' }}>No Insights for this Month</h3>
          <p style={{ color: '#64748b', fontSize: '0.9rem' }}>Try selecting a different month from the dropdown above.</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
          {/* Dashboard Insights Summary */}
          {data.insights.DASHBOARD_INSIGHTS && (
            <div style={{ background: '#f8fafc', padding: '1.5rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
              <h4 style={{ color: '#0f172a', marginBottom: '1rem', fontSize: '1.1rem' }}>Monthly Overview</h4>
              <p style={{ color: '#475569', lineHeight: '1.6', whiteSpace: 'pre-wrap' }}>
                {data.insights.DASHBOARD_INSIGHTS.content}
              </p>
            </div>
          )}

          {/* Risk Analysis */}
          {data.insights.RISK_ANALYSIS && (
            <div style={{ background: '#fff1f2', padding: '1.5rem', borderRadius: '12px', border: '1px solid #fecdd3' }}>
              <h4 style={{ color: '#9f1239', marginBottom: '1rem', fontSize: '1.1rem' }}>Academic Standing Risk</h4>
              <p style={{ color: '#be123c', fontWeight: 600, fontSize: '1.5rem', marginBottom: '0.5rem' }}>
                {data.insights.RISK_ANALYSIS.content} RISK
              </p>
              <p style={{ color: '#9f1239', fontSize: '0.9rem' }}>Generated based on attendance, submissions, and grades for {new Date(`${month}-01`).toLocaleDateString('en-IN', { month: 'long' })}.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
