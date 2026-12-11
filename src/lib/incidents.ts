/** Labels and colours for incidents, shared by server and client code. */

export const INCIDENT_CATEGORIES = ["BREAKDOWN", "ACCIDENT", "DELAY", "SECURITY", "MEDICAL", "OTHER"] as const;
export const INCIDENT_SEVERITIES = ["LOW", "MEDIUM", "HIGH"] as const;
export type IncidentCategory = (typeof INCIDENT_CATEGORIES)[number];
export type IncidentSeverity = (typeof INCIDENT_SEVERITIES)[number];

export const CATEGORY_LABEL: Record<IncidentCategory, string> = {
  BREAKDOWN: "Vehicle breakdown",
  ACCIDENT: "Accident",
  DELAY: "Delay",
  SECURITY: "Security",
  MEDICAL: "Medical",
  OTHER: "Other",
};

export const SEVERITY_LABEL: Record<IncidentSeverity, string> = { LOW: "Minor", MEDIUM: "Moderate", HIGH: "Serious" };

export const SEVERITY_TONE: Record<IncidentSeverity, string> = {
  LOW: "bg-slate-100 text-slate-700 ring-slate-200",
  MEDIUM: "bg-amber-50 text-amber-800 ring-amber-200",
  HIGH: "bg-red-50 text-red-700 ring-red-200",
};
