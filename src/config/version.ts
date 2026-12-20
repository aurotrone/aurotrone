import { parse as parseSemver, type SemVer } from "semver";
import {
  compareOSemver,
  isOCorrectionSemver,
  normalizeLegacyDotBetaVersion,
} from "../infra/semver.js";

function parseOVersion(raw: string | null | undefined): SemVer | null {
  if (!raw) {
    return null;
  }
  const normalized = normalizeLegacyDotBetaVersion(raw.trim());
  return parseSemver(normalized);
}

export function normalizeOVersionBase(raw: string | null | undefined): string | null {
  const parsed = parseOVersion(raw);
  if (!parsed) {
    return null;
  }
  return `${parsed.major}.${parsed.minor}.${parsed.patch}`;
}

export function compareOVersions(
  a: string | null | undefined,
  b: string | null | undefined,
): number | null {
  const parsedA = parseOVersion(a);
  const parsedB = parseOVersion(b);
  if (!parsedA || !parsedB) {
    return null;
  }
  return compareOSemver(parsedA, parsedB);
}

export function shouldWarnOnTouchedVersion(
  current: string | null | undefined,
  touched: string | null | undefined,
): boolean {
  const parsedCurrent = parseOVersion(current);
  const parsedTouched = parseOVersion(touched);
  if (parsedCurrent && parsedTouched && parsedCurrent.compareMain(parsedTouched) === 0) {
    if (parsedTouched.prerelease.length === 0 || isOCorrectionSemver(parsedTouched)) {
      return false;
    }
  }
  return parsedCurrent !== null && parsedTouched !== null
    ? compareOSemver(parsedCurrent, parsedTouched) < 0
    : false;
}
