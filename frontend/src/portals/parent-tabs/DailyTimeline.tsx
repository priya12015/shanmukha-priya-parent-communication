import { useState, useEffect } from 'react';
import { api } from '@/services/api';
import { Clock } from 'lucide-react';

export default function DailyTimeline({ studentId }: { studentId: string }) {
  const [timeline, setTimeline] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!studentId) return;
    setLoading(true);
    api.get(`/api/parent/timeline/${studentId}`)
      .then(res => setTimeline(res.data.data))
      .catch(err => console.error(err))
      .finally(() => setLoading(false));
  }, [studentId]);

  if (loading) return <div className="dashboard-panel">Loading Timeline...</div>;

  if (!timeline.length) {
    return (
      <div className="dashboard-panel" style={{ textAlign: 'center', padding: '3rem' }}>
        <Clock size={40} style={{ margin: '0 auto', color: '#94a3b8' }} />
        <h3 style={{ marginTop: '1rem', color: '#475569' }}>No Daily Summaries Yet</h3>
        <p style={{ color: '#64748b', fontSize: '0.9rem' }}>AI summaries are generated at the end of each school day.</p>
      </div>
    );
  }

  return (
    <div className="dashboard-panel">
      <h3 className="panel-title" style={{ marginBottom: '1.5rem' }}>Daily Summary Timeline</h3>
      
      <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
        {timeline.map((dayGroup) => (
          <div key={dayGroup.date} style={{ display: 'flex', gap: '1rem' }}>
            <div style={{
              width: '100px',
              flexShrink: 0,
              paddingTop: '0.5rem',
              fontWeight: 600,
              color: '#334155',
              borderRight: '2px solid #e2e8f0',
              paddingRight: '1rem',
              textAlign: 'right'
            }}>
              {new Date(dayGroup.date).toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric' })}
            </div>
            
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {dayGroup.reports.map((report: any) => (
                <div key={report.id} style={{ 
                  background: 'var(--portal-bg)', 
                  padding: '1.25rem', 
                  borderRadius: '12px',
                  border: '1px solid var(--portal-border)'
                }}>
                  <div style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '0.5rem' }}>
                    Generated at {new Date(report.generatedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                  </div>
                  <div style={{ fontSize: '1rem', color: 'var(--portal-text-primary)', whiteSpace: 'pre-wrap', lineHeight: '1.6' }}>
                    {report.content}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
