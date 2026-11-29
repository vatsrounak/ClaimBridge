export interface RemoteConfigValues {
  routing_field_triage_mode: 'prefer_on_device' | 'prefer_in_cloud';
  enforce_local_pii_airlock: boolean;
  cloud_synthesis_model: string;
  cloud_fallback_model: string;
  cloud_escalation_char_threshold: number;
}

export const BUNDLED_REMOTE_CONFIG_DEFAULTS: RemoteConfigValues = {
  routing_field_triage_mode: 'prefer_on_device',
  enforce_local_pii_airlock: true,
  cloud_synthesis_model: 'gemini-3.8-flash',
  cloud_fallback_model: 'gemini-3.8-flash',
  cloud_escalation_char_threshold: 6000,
};

let currentConfig: RemoteConfigValues = { ...BUNDLED_REMOTE_CONFIG_DEFAULTS };

export function getRemoteConfigValues(): RemoteConfigValues {
  return currentConfig;
}

export function updateRemoteConfigValues(updates: Partial<RemoteConfigValues>): RemoteConfigValues {
  currentConfig = { ...currentConfig, ...updates };
  return currentConfig;
}
