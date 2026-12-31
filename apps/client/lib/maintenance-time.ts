const meridiem = (value: string) => value.replace("AM", "a.m.").replace("PM", "p.m.");

export function formatTime(iso: string): string {
  return meridiem(new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }));
}

export function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
}
