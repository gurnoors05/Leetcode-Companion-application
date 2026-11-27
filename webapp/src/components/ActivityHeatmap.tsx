import { useEffect, useRef } from 'react';
import { ActivityCalendar, type ThemeInput } from 'react-activity-calendar';
import 'react-activity-calendar/tooltips.css';
import { useTheme } from '@/theme';
import { toCalendar } from '@/lib/activity';

// Sequential single-hue ramp (the "accepted" green), light → dark; step 0 is the empty board
const THEME: ThemeInput = {
  light: ['#E3E8EE', '#BFE3D1', '#7CC6A3', '#33A173', '#167A56'],
  dark: ['#1F2A3A', '#1D4A3B', '#24785A', '#35A47A', '#4CC594'],
};

export default function ActivityHeatmap({
  data, unit, weeks,
}: { data: { date: string; count: number; level?: number }[]; unit: string; weeks?: number }) {
  const theme = useTheme();
  const scroller = useRef<HTMLDivElement>(null);
  const series = weeks ? toCalendar(data, weeks) : (data as { date: string; count: number; level: number }[]);
  // On narrow screens the calendar scrolls; start at the most recent weeks
  useEffect(() => {
    // The calendar scrolls inside its own container
    const el = scroller.current?.querySelector<HTMLElement>('[class*="scroll-container"]') ?? scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [data]);
  return (
    <div ref={scroller} className="overflow-x-auto">
      <ActivityCalendar
        data={series}
        theme={THEME}
        colorScheme={theme}
        blockSize={12}
        blockMargin={3}
        blockRadius={3}
        fontSize={12}
        showWeekdayLabels
        labels={{ totalCount: `{{count}} ${unit} in this period` }}
        tooltips={{ activity: { text: (a) => `${a.count} ${unit} on ${new Date(a.date + 'T00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` } }}
        style={{ color: 'rgb(var(--ink-2))' }}
      />
    </div>
  );
}
