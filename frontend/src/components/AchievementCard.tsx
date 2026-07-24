import { useState, useEffect } from 'react';
import { api } from '@/services/api';
import { Star } from 'lucide-react';

interface AchievementCardProps {
  studentId: string;
}

export default function AchievementCard({ studentId }: AchievementCardProps) {
  const [achievement, setAchievement] = useState<any>(null);

  useEffect(() => {
    if (!studentId) return;

    api.get(`/api/ai/reports?studentId=${studentId}&type=ACHIEVEMENT`)
      .then(res => {
        const report = res.data.data;
        if (!report) return;

        // Check if report is older than 7 days
        const generatedAt = new Date(report.generatedAt);
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

        if (generatedAt >= sevenDaysAgo) {
          setAchievement(report);
        }
      })
      .catch(err => {
        console.error('Failed to fetch achievement report:', err);
      });
  }, [studentId]);

  if (!achievement) return null;

  return (
    <div className="bg-white rounded-xl p-5 mb-6 shadow-sm border border-gray-100 relative overflow-hidden" style={{ borderLeft: '4px solid #f59e0b' }}>
      <div className="flex items-start gap-4">
        <div className="p-3 bg-amber-50 text-amber-500 rounded-lg flex-shrink-0">
          <Star size={24} className="fill-amber-500" />
        </div>
        <div>
          <h3 className="font-semibold text-gray-900 text-lg mb-1">Achievement Unlocked!</h3>
          <p className="text-gray-600 text-sm">{achievement.content}</p>
        </div>
      </div>
    </div>
  );
}
