import type { Entry } from "./files.ts";

export function formatDate(date: Date, format: string, locale?: string) {
  const name = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, options).format(date);
  const pad = (n: number) => String(n).padStart(2, "0");
  const hour = date.getHours() % 12 || 12;
  const tokens: Record<string, () => string> = {
    YYYY: () => String(date.getFullYear()),
    YY: () => pad(date.getFullYear() % 100),
    MMMM: () => name({ month: "long" }),
    MMM: () => name({ month: "short" }),
    MM: () => pad(date.getMonth() + 1),
    M: () => String(date.getMonth() + 1),
    DD: () => pad(date.getDate()),
    D: () => String(date.getDate()),
    dddd: () => name({ weekday: "long" }),
    ddd: () => name({ weekday: "short" }),
    HH: () => pad(date.getHours()),
    H: () => String(date.getHours()),
    hh: () => pad(hour),
    h: () => String(hour),
    mm: () => pad(date.getMinutes()),
    m: () => String(date.getMinutes()),
    ss: () => pad(date.getSeconds()),
    s: () => String(date.getSeconds()),
    A: () => (date.getHours() < 12 ? "AM" : "PM"),
    a: () => (date.getHours() < 12 ? "am" : "pm"),
  };
  // Longest token first. Text in [brackets] is copied as it is.
  return format.replace(
    /\[([^\]]*)\]|YYYY|YY|MMMM|MMM|MM|M|DD|D|dddd|ddd|HH|H|hh|h|mm|m|ss|s|A|a/g,
    (token, literal?: string) => literal ?? tokens[token](),
  );
}

/** What a new daily notes vault starts with. No time in it, so copies made on two devices are the same. */
export const DAILY_TEMPLATE = `# {{title}}

{{date:dddd D MMMM YYYY}}

## To do

- [ ] 

## Notes
`;

type Values = { title: string; now: Date; dateFormat: string; timeFormat: string; locale?: string };

export function renderTemplate(text: string, { title, now, dateFormat, timeFormat, locale }: Values) {
  return text.replace(/\{\{\s*(title|date|time)\s*(?::([^}]+))?\}\}/gi, (_, key: string, format?: string) => {
    if (key.toLowerCase() === "title") return title;
    return formatDate(now, format?.trim() || (key.toLowerCase() === "date" ? dateFormat : timeFormat), locale);
  });
}

export const listTemplates = (entries: Entry[], folder: string) =>
  entries.filter((e) => !e.folder && e.path.startsWith(folder + "/"));
