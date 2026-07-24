import { useState, useEffect } from 'react';
import { api } from '@/services/api';
import { motion } from 'framer-motion';
import { 
  ChevronLeft, 
  ChevronRight, 
  Calendar as CalendarIcon, 
  Clock, 
  Tag, 
  Search,
  Filter,
  Info
} from 'lucide-react';

interface CalendarEvent {
  id: string;
  title: string;
  description?: string;
  startDate: string;
  endDate?: string;
  category: string; // e.g., HOLIDAY, EXAM, EVENT, DEADLINE, PTM
  applicableClasses: string[];
  status: string;
}

export default function CalendarTab({ studentId }: { studentId: string }) {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(new Date());
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  useEffect(() => {
    setLoading(true);
    // Fetch parent calendar events
    api.get('/api/parent/calendar')
      .then(res => {
        setEvents(res.data.data || []);
      })
      .catch(err => {
        console.error('Failed to fetch calendar events:', err);
      })
      .finally(() => {
        setLoading(false);
      });
  }, [studentId]);

  // Calendar calculations
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const firstDayOfMonth = new Date(year, month, 1).getDay();
  // Adjust first day of week (standard JS is 0=Sunday, let's make it 0=Monday or keep default Sunday-first)
  // Let's use Sunday-first layout for general familiarity, but we can do Monday-first easily:
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const prevMonthDays = new Date(year, month, 0).getDate();
  
  const calendarCells: { date: Date; isCurrentMonth: boolean }[] = [];

  // Previous month padding days
  const paddingDays = firstDayOfMonth === 0 ? 6 : firstDayOfMonth - 1; // Monday-first calculation
  for (let i = paddingDays - 1; i >= 0; i--) {
    calendarCells.push({
      date: new Date(year, month - 1, prevMonthDays - i),
      isCurrentMonth: false
    });
  }

  // Current month days
  for (let i = 1; i <= daysInMonth; i++) {
    calendarCells.push({
      date: new Date(year, month, i),
      isCurrentMonth: true
    });
  }

  // Next month padding days
  const remainingCells = 42 - calendarCells.length; // 6 rows of 7 days
  for (let i = 1; i <= remainingCells; i++) {
    calendarCells.push({
      date: new Date(year, month + 1, i),
      isCurrentMonth: false
    });
  }

  const handlePrevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };

  const getEventsForDate = (date: Date) => {
    return filteredEvents.filter(event => {
      const start = new Date(event.startDate);
      start.setHours(0,0,0,0);
      const cellDate = new Date(date);
      cellDate.setHours(0,0,0,0);

      if (event.endDate) {
        const end = new Date(event.endDate);
        end.setHours(23,59,59,999);
        return cellDate >= start && cellDate <= end;
      }
      return start.getTime() === cellDate.getTime();
    });
  };

  // Get color schemes based on event category
  const getCategoryColor = (category: string) => {
    switch (category.toUpperCase()) {
      case 'HOLIDAY':
        return {
          bg: '#fee2e2',
          text: '#ef4444',
          border: '#fca5a5',
          dot: '#ef4444',
          badge: 'badge-danger'
        };
      case 'EXAM':
        return {
          bg: '#e0f2fe',
          text: '#0284c7',
          border: '#bae6fd',
          dot: '#0284c7',
          badge: 'badge-info'
        };
      case 'DEADLINE':
      case 'FEE':
        return {
          bg: '#fef3c7',
          text: '#d97706',
          border: '#fcd34d',
          dot: '#d97706',
          badge: 'badge-warning'
        };
      case 'PTM':
      case 'MEETING':
        return {
          bg: '#f3e8ff',
          text: '#7e22ce',
          border: '#e9d5ff',
          dot: '#7e22ce',
          badge: 'badge-primary'
        };
      default:
        return {
          bg: '#e8f5e9',
          text: '#2e7d32',
          border: '#c8e6c9',
          dot: '#4caf50',
          badge: 'badge-success'
        };
    }
  };

  const categories = ['ALL', 'HOLIDAY', 'EXAM', 'DEADLINE', 'PTM', 'EVENT'];

  // Filter events for list
  const filteredEvents = events.filter(event => {
    const matchesSearch = event.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
      (event.description && event.description.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesCategory = categoryFilter === 'ALL' || event.category.toUpperCase() === categoryFilter;
    return matchesSearch && matchesCategory;
  });

  const selectedDateEvents = selectedDate ? getEventsForDate(selectedDate) : [];

  const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  if (loading) {
    return (
      <div className="dashboard-panel" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '400px', gap: '1rem' }}>
        <div style={{ width: '40px', height: '40px', border: '4px solid var(--portal-border-color)', borderTopColor: 'var(--portal-primary)', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
        <span style={{ fontSize: '0.9rem', color: 'var(--portal-text-light)', fontWeight: 500 }}>Loading calendar events...</span>
      </div>
    );
  }

  return (
    <div className="flex flex-column gap-5">
      {/* Search & Category Filter Header */}
      <div className="dashboard-panel" style={{ padding: '1.25rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flex: 1, minWidth: '280px', position: 'relative' }}>
            <Search size={18} style={{ position: 'absolute', left: '12px', color: 'var(--portal-text-light)' }} />
            <input 
              type="text" 
              placeholder="Search academic calendar events..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                padding: '0.6rem 0.6rem 0.6rem 2.2rem',
                border: '1px solid var(--portal-border-color)',
                borderRadius: '8px',
                background: 'var(--portal-bg-app)',
                color: 'inherit',
                outline: 'none',
                fontSize: '0.9rem'
              }}
            />
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <Filter size={16} style={{ color: 'var(--portal-text-light)' }} />
            <span style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--portal-text-secondary)' }}>Category:</span>
            <div style={{ display: 'flex', gap: '0.25rem', overflowX: 'auto' }}>
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setCategoryFilter(cat)}
                  style={{
                    padding: '0.4rem 0.8rem',
                    borderRadius: '6px',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    border: '1px solid',
                    borderColor: categoryFilter === cat ? 'var(--portal-primary)' : 'var(--portal-border-color)',
                    background: categoryFilter === cat ? 'var(--portal-primary)' : 'transparent',
                    color: categoryFilter === cat ? '#fff' : 'var(--portal-text-secondary)',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease'
                  }}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr', gap: '1.5rem', width: '100%' }}>
        
        {/* Left Side: Calendar Grid Panel */}
        <div className="dashboard-panel" style={{ padding: '1.5rem' }}>
          
          {/* Calendar Controller Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <CalendarIcon style={{ color: 'var(--portal-primary)' }} size={22} />
              <h2 style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0, color: 'var(--portal-text-primary)' }}>
                {monthNames[month]} {year}
              </h2>
            </div>
            
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button 
                onClick={handlePrevMonth}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '34px',
                  height: '34px',
                  borderRadius: '8px',
                  border: '1px solid var(--portal-border-color)',
                  background: 'transparent',
                  color: 'var(--portal-text-primary)',
                  cursor: 'pointer',
                  transition: 'background 0.2s'
                }}
              >
                <ChevronLeft size={18} />
              </button>
              <button 
                onClick={() => setCurrentDate(new Date())}
                style={{
                  padding: '0 0.8rem',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  borderRadius: '8px',
                  border: '1px solid var(--portal-border-color)',
                  background: 'transparent',
                  color: 'var(--portal-text-primary)',
                  cursor: 'pointer'
                }}
              >
                Today
              </button>
              <button 
                onClick={handleNextMonth}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '34px',
                  height: '34px',
                  borderRadius: '8px',
                  border: '1px solid var(--portal-border-color)',
                  background: 'transparent',
                  color: 'var(--portal-text-primary)',
                  cursor: 'pointer',
                  transition: 'background 0.2s'
                }}
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>

          {/* Calendar Table Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '6px' }}>
            
            {/* Weekdays */}
            {weekdays.map((day) => (
              <div 
                key={day} 
                style={{ 
                  textAlign: 'center', 
                  fontWeight: 600, 
                  fontSize: '0.8rem', 
                  color: 'var(--portal-text-light)', 
                  paddingBottom: '0.5rem' 
                }}
              >
                {day}
              </div>
            ))}

            {/* Days Cells */}
            {calendarCells.map((cell, idx) => {
              const dayEvents = getEventsForDate(cell.date);
              const isSelected = selectedDate && cell.date.toDateString() === selectedDate.toDateString();
              const isToday = cell.date.toDateString() === new Date().toDateString();

              return (
                <div
                  key={idx}
                  onClick={() => setSelectedDate(cell.date)}
                  style={{
                    position: 'relative',
                    aspectRatio: '1.2/1',
                    borderRadius: '8px',
                    border: isSelected 
                      ? '2px solid var(--portal-primary)' 
                      : '1px solid var(--portal-border-color)',
                    background: isSelected 
                      ? 'rgba(59, 130, 246, 0.05)' 
                      : cell.isCurrentMonth 
                        ? 'var(--portal-bg-secondary)' 
                        : 'var(--portal-bg-app)',
                    opacity: cell.isCurrentMonth ? 1 : 0.45,
                    cursor: 'pointer',
                    padding: '6px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    transition: 'all 0.15s ease',
                    boxShadow: isSelected ? '0 4px 12px rgba(59, 130, 246, 0.15)' : 'none'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span 
                      style={{
                        fontSize: '0.85rem',
                        fontWeight: isToday || isSelected ? 700 : 500,
                        color: isToday 
                          ? 'var(--portal-primary)' 
                          : isSelected 
                            ? 'var(--portal-primary)' 
                            : 'var(--portal-text-primary)',
                        background: isToday ? '#eff6ff' : 'transparent',
                        padding: isToday ? '2px 6px' : '0',
                        borderRadius: '4px'
                      }}
                    >
                      {cell.date.getDate()}
                    </span>
                    
                    {isToday && (
                      <span style={{ fontSize: '0.6rem', color: 'var(--portal-primary)', fontWeight: 700 }}>TODAY</span>
                    )}
                  </div>

                  {/* Event indicators */}
                  <div style={{ display: 'flex', gap: '3px', flexWrap: 'wrap', marginTop: '4px', overflow: 'hidden' }}>
                    {dayEvents.slice(0, 3).map((event) => {
                      const colors = getCategoryColor(event.category);
                      return (
                        <div
                          key={event.id}
                          style={{
                            width: '6px',
                            height: '6px',
                            borderRadius: '50%',
                            backgroundColor: colors.dot
                          }}
                          title={event.title}
                        />
                      );
                    })}
                    {dayEvents.length > 3 && (
                      <span style={{ fontSize: '0.6rem', color: 'var(--portal-text-light)', fontWeight: 600 }}>
                        +{dayEvents.length - 3}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div style={{ marginTop: '1.5rem', display: 'flex', gap: '1rem', flexWrap: 'wrap', fontSize: '0.75rem' }}>
            <span style={{ fontWeight: 600, color: 'var(--portal-text-light)' }}>Legend:</span>
            {categories.filter(c => c !== 'ALL').map(cat => {
              const colors = getCategoryColor(cat);
              return (
                <div key={cat} style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: colors.dot }} />
                  <span style={{ color: 'var(--portal-text-secondary)' }}>{cat}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Side: Event Details & Upcoming Events Sidebar */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          
          {/* Selected Date Events */}
          <div className="dashboard-panel" style={{ padding: '1.5rem' }}>
            <h3 className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
              <Clock size={16} style={{ color: 'var(--portal-primary)' }} />
              Schedule for {selectedDate ? selectedDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : 'Selected Date'}
            </h3>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {selectedDateEvents.length > 0 ? (
                selectedDateEvents.map((event) => {
                  const colors = getCategoryColor(event.category);
                  return (
                    <motion.div
                      key={event.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      style={{
                        padding: '1rem',
                        borderRadius: '10px',
                        borderLeft: `4px solid ${colors.dot}`,
                        background: colors.bg,
                        border: `1px solid ${colors.border}`,
                        borderLeftWidth: '4px'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.25rem' }}>
                        <h4 style={{ margin: 0, fontWeight: 700, fontSize: '0.92rem', color: colors.text }}>
                          {event.title}
                        </h4>
                        <span style={{ 
                          fontSize: '0.68rem', 
                          fontWeight: 700, 
                          color: '#fff', 
                          background: colors.dot, 
                          padding: '2px 6px', 
                          borderRadius: '4px',
                          textTransform: 'uppercase'
                        }}>
                          {event.category}
                        </span>
                      </div>
                      
                      {event.description && (
                        <p style={{ margin: '0.25rem 0', fontSize: '0.8rem', color: '#334155', lineHeight: 1.4 }}>
                          {event.description}
                        </p>
                      )}

                      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginTop: '0.5rem', fontSize: '0.72rem', color: '#64748b' }}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
                          <Clock size={12} />
                          {new Date(event.startDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                        {event.applicableClasses && (
                          <span style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
                            <Tag size={12} />
                            Class: {event.applicableClasses.join(', ')}
                          </span>
                        )}
                      </div>
                    </motion.div>
                  );
                })
              ) : (
                <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--portal-text-light)', border: '1px dashed var(--portal-border-color)', borderRadius: '8px' }}>
                  <Info size={24} style={{ margin: '0 auto 0.5rem', display: 'block', opacity: 0.5 }} />
                  <span style={{ fontSize: '0.82rem' }}>No events scheduled for this day.</span>
                </div>
              )}
            </div>
          </div>

          {/* Upcoming Events List */}
          <div className="dashboard-panel" style={{ padding: '1.5rem', flex: 1, display: 'flex', flexDirection: 'column' }}>
            <h3 className="panel-title" style={{ marginBottom: '1rem' }}>Upcoming Events</h3>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', overflowY: 'auto', maxHeight: '420px', flex: 1 }}>
              {filteredEvents.length > 0 ? (
                filteredEvents.map((event) => {
                  const colors = getCategoryColor(event.category);
                  const isPast = new Date(event.startDate).getTime() < new Date().getTime();

                  return (
                    <div
                      key={event.id}
                      style={{
                        padding: '0.9rem',
                        borderRadius: '8px',
                        border: '1px solid var(--portal-border-color)',
                        background: 'var(--portal-bg-secondary)',
                        opacity: isPast ? 0.6 : 1,
                        cursor: 'pointer'
                      }}
                      onClick={() => {
                        setSelectedDate(new Date(event.startDate));
                        setCurrentDate(new Date(event.startDate));
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', marginBottom: '0.25rem' }}>
                        <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--portal-text-primary)' }}>
                          {event.title}
                        </span>
                        <span style={{
                          fontSize: '0.65rem',
                          fontWeight: 700,
                          backgroundColor: colors.bg,
                          color: colors.text,
                          padding: '1px 5px',
                          borderRadius: '4px',
                          border: `1px solid ${colors.border}`,
                          textTransform: 'uppercase',
                          height: 'fit-content'
                        }}>
                          {event.category}
                        </span>
                      </div>
                      
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.72rem', color: 'var(--portal-text-light)', marginTop: '0.4rem' }}>
                        <span>
                          {new Date(event.startDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                        </span>
                        {event.applicableClasses && (
                          <span>Class: {event.applicableClasses.join(', ')}</span>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--portal-text-light)' }}>
                  <span>No events match your criteria.</span>
                </div>
              )}
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
