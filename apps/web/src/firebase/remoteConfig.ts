import {
  getRemoteConfig,
  fetchAndActivate,
  getString,
  getBoolean,
  getNumber,
} from 'firebase/remote-config';
import { getFirebaseApp, usesFirebaseEmulators } from './init.ts';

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
  cloud_synthesis_model: 'gemini-3.5-flash-lite',
  cloud_fallback_model: 'gemini-3.5-flash-lite',
  cloud_escalation_char_threshold: 6000,
};

let currentConfig: RemoteConfigValues = { ...BUNDLED_REMOTE_CONFIG_DEFAULTS };

/**
 * Fetches and activates live Firebase Remote Config parameters when Firebase is configured.
 * Falls back cleanly to bundled defaults (pinned to gemini-3.5-flash-lite) when offline or unconfigured.
 */
export async function refreshRemoteConfig(): Promise<RemoteConfigValues> {
  if (typeof window === 'undefined') {
    return currentConfig;
  }

  try {
    if (usesFirebaseEmulators) return currentConfig;
    const app = getFirebaseApp();
    if (!app) {
      return currentConfig;
    }

    const rc = getRemoteConfig(app);
    rc.settings.minimumFetchIntervalMillis = 15_000;
    rc.defaultConfig = {
      routing_field_triage_mode: BUNDLED_REMOTE_CONFIG_DEFAULTS.routing_field_triage_mode,
      enforce_local_pii_airlock: BUNDLED_REMOTE_CONFIG_DEFAULTS.enforce_local_pii_airlock,
      cloud_synthesis_model: BUNDLED_REMOTE_CONFIG_DEFAULTS.cloud_synthesis_model,
      cloud_fallback_model: BUNDLED_REMOTE_CONFIG_DEFAULTS.cloud_fallback_model,
      cloud_escalation_char_threshold:
        BUNDLED_REMOTE_CONFIG_DEFAULTS.cloud_escalation_char_threshold,
    };

    await fetchAndActivate(rc);

    const routingMode = getString(rc, 'routing_field_triage_mode');
    currentConfig = {
      routing_field_triage_mode:
        routingMode === 'prefer_in_cloud' ? 'prefer_in_cloud' : 'prefer_on_device',
      enforce_local_pii_airlock: getBoolean(rc, 'enforce_local_pii_airlock'),
      cloud_synthesis_model:
        getString(rc, 'cloud_synthesis_model') ||
        BUNDLED_REMOTE_CONFIG_DEFAULTS.cloud_synthesis_model,
      cloud_fallback_model:
        getString(rc, 'cloud_fallback_model') ||
        BUNDLED_REMOTE_CONFIG_DEFAULTS.cloud_fallback_model,
      cloud_escalation_char_threshold:
        getNumber(rc, 'cloud_escalation_char_threshold') ||
        BUNDLED_REMOTE_CONFIG_DEFAULTS.cloud_escalation_char_threshold,
    };
  } catch (err) {
    console.warn('Remote Config fetch skipped (using bundled defaults):', err);
  }

  return currentConfig;
}

export function getRemoteConfigValues(): RemoteConfigValues {
  return currentConfig;
}

export function updateRemoteConfigValues(
  updates: Partial<RemoteConfigValues>
): RemoteConfigValues {
  currentConfig = { ...currentConfig, ...updates };
  return currentConfig;
}
