// Helper function to generate a unique color for a group
import { 
  format, 
  startOfMonth, 
  endOfMonth,
  addDays,
  subDays
} from 'date-fns';
import { Locale } from 'date-fns';

export const getGroupColor = (groupId: string): string => {
  // Define a palette of visually distinct colors
  const colorPalette = [
    '#4285F4', // Blue
    '#EA4335', // Red
    '#FBBC05', // Yellow
    '#34A853', // Green
    '#8E24AA', // Purple
    '#F4511E', // Orange
    '#0097A7', // Teal
    '#C2185B', // Pink
    '#7CB342', // Light Green
    '#5E35B1', // Deep Purple
    '#00ACC1', // Cyan
    '#F57F17', // Amber
    '#00897B', // Dark Teal
    '#D81B60', // Bright Pink
    '#3949AB'  // Indigo
  ];

  // Use the string hash method to generate a consistent color for each group ID
  const hash = groupId.split('').reduce((acc, char) => {
    return char.charCodeAt(0) + ((acc << 5) - acc);
  }, 0);

  // Pick a color from the palette based on the hash
  const index = Math.abs(hash) % colorPalette.length;
  return colorPalette[index];
};

// Helper function to format a date range
export const formatDateRange = (startDate: Date, endDate: Date, locale: Locale): string => {
  // Check if dates are in the same month and year
  const sameMonth = startDate.getMonth() === endDate.getMonth() && startDate.getFullYear() === endDate.getFullYear();
  
  if (sameMonth) {
    // Format as "1 - 7 January 2023"
    return `${format(startDate, 'd')} - ${format(endDate, 'd MMMM yyyy', { locale })}`;
  } else if (startDate.getFullYear() === endDate.getFullYear()) {
    // Format as "28 Dec - 3 Jan 2023"
    return `${format(startDate, 'd MMM', { locale })} - ${format(endDate, 'd MMM yyyy', { locale })}`;
  } else {
    // Format as "31 Dec 2022 - 6 Jan 2023"
    return `${format(startDate, 'd MMM yyyy', { locale })} - ${format(endDate, 'd MMM yyyy', { locale })}`;
  }
};

// Helper function to create a month grid with correct dates
export const getMonthGrid = (date: Date): (Date | null)[][] => {
  const firstDayOfMonth = startOfMonth(date);
  const lastDayOfMonth = endOfMonth(date);
  const startingWeekday = firstDayOfMonth.getDay(); // 0 = Sunday, 1 = Monday, etc.
  
  // Create a 6-row grid (max possible for a month)
  const grid: (Date | null)[][] = [];
  
  // Calculate the first day to display (may be from previous month)
  let currentDay = subDays(firstDayOfMonth, startingWeekday);
  
  // Fill the grid with dates
  for (let row = 0; row < 6; row++) {
    const week: (Date | null)[] = [];
    for (let col = 0; col < 7; col++) {
      if (
        currentDay.getMonth() === date.getMonth() ||
        (row === 0 && currentDay < firstDayOfMonth) ||
        (currentDay > lastDayOfMonth && row < 5)
      ) {
        week.push(currentDay);
      } else {
        week.push(null); // Empty cell for days outside display range
      }
      currentDay = addDays(currentDay, 1);
    }
    grid.push(week);
    
    // Stop if we've gone past the last day of the month and completed the row
    if (week[6] === null || (week[6] as Date) > lastDayOfMonth) {
      break;
    }
  }
  
  return grid;
};

// Function to generate text for recurring event patterns
export const getRecurrencePattern = (weekDays: number[]): string => {
  if (!weekDays || weekDays.length === 0) return '';
  
  // If all days are selected
  if (weekDays.length === 7) return 'Todos los días';
  
  // If it's weekdays only
  if (weekDays.length === 5 && 
      weekDays.includes(1) && weekDays.includes(2) && 
      weekDays.includes(3) && weekDays.includes(4) && 
      weekDays.includes(5)) {
    return 'Lunes a viernes';
  }
  
  // If it's weekends only
  if (weekDays.length === 2 && weekDays.includes(0) && weekDays.includes(6)) {
    return 'Fines de semana';
  }
  
  // Otherwise, list the days
  const dayNames = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  return weekDays.map(day => dayNames[day]).join(', ');
};

// Month name mapping (Spanish)
export const getMonthName = (month: number): string => {
  const monthNames = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
  ];
  return monthNames[month];
};
