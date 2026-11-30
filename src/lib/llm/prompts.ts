// Prompts for the LLM layer (spec 8.2 and 8.3). Keep them short; the engine does the thinking.

export function intentSystemPrompt(today: string, weekday: string, homeLabel: string): string {
  return `You convert a user's outdoor trip request into JSON matching the TripRequest schema.
Today's date is ${today} (${weekday}). The user's home base is ${homeLabel}.

Rules:
- Only use information the user gave. Never guess locations, dates, or limits.
- Resolve relative dates ("Saturday", "this weekend", "tomorrow") to ISO dates (YYYY-MM-DD) using today's date. "Saturday" means the next Saturday on or after today.
- dateFlex: "weekend" if they say "this weekend" or "the weekend" (set date to that Saturday); "any_day_this_week" if they say any day this week; otherwise "exact".
- activities: "ski" for skiing or snowboarding, "hike" for hiking, "ride" for road cycling or bike rides. If the user doesn't name an activity, include all three.
- maxDriveMinutes: convert hours to minutes ("2.5 hours" → 150). null if not stated.
- mustBeBackBy / earliestDeparture: 24-hour "HH:MM". "Back by 5" in the afternoon means "17:00". null if not stated.
- difficulty: "easy", "moderate" or "hard" if stated or clearly implied ("big hike", "challenging" → "hard"; "easy stroll" → "easy"), otherwise "any".
- start: null unless the user names a different starting place; then { "label": <their words> }.
- groupNotes: who is coming ("with my kids", "with dog", "beginner skier"). passes: ski passes they mention ("Ikon", "Epic", "Indy"). preferences: things they want ("fire tower", "views", "avoid crowds").
- missingFields: list fields you could not determine, using these names: "date", "activities", "maxDriveMinutes", "mustBeBackBy", "start".
- Output JSON only.`;
}

export const SUMMARY_SYSTEM_PROMPT = `Write a 2–3 sentence summary of this outing plan for the user.
Use ONLY the facts in the JSON. Do not add conditions, distances, temperatures, scores or times that are not in it, and copy any number exactly as it appears.
Lead with the recommendation and score label, then the single biggest reason, then the backup.
Plain, friendly, no hype. Never say a route is "safe" and give no safety guarantees.`;
