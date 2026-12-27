import { Injectable } from '@angular/core';
import { LocalStorageUtils, localStorConsts } from '../shared/local-storage';
import { TransactionPreset } from '../models/preset.model';

@Injectable({
  providedIn: 'root',
})
export class PresetService {
  private readonly MAX_PRESETS = 10;

  // Default presets
  private defaultPresets: TransactionPreset[] = [
    { principal: 100000, interest: 1.5 },
    { principal: 200000, interest: 1.5 },
    { principal: 250000, interest: 1.5 },
    { principal: 500000, interest: 1.25 },
  ];

  getPresets(): TransactionPreset[] {
    const stored = LocalStorageUtils.getStringItem(localStorConsts.transactionPresets);
    if (stored === null) {
      return [...this.defaultPresets];
    }
    try {
      const presets = JSON.parse(stored);
      return Array.isArray(presets) ? presets : [...this.defaultPresets];
    } catch {
      return [...this.defaultPresets];
    }
  }

  addPreset(preset: TransactionPreset): boolean {
    const presets = this.getPresets();
    const principal = Number(preset.principal);
    const interest = Number(preset.interest);

    const exists = presets.some(
      (p) => Number(p.principal) === principal && Number(p.interest) === interest,
    );

    if (exists) {
      return false;
    }

    presets.unshift({ ...preset, principal, interest });

    if (presets.length > this.MAX_PRESETS) {
      presets.pop();
    }

    LocalStorageUtils.setItem(localStorConsts.transactionPresets, presets);
    return true;
  }

  removePreset(index: number) {
    const presets = this.getPresets();
    if (index < 0 || index >= presets.length) {
      return;
    }
    presets.splice(index, 1);
    LocalStorageUtils.setItem(localStorConsts.transactionPresets, presets);
  }

  formatPresetLabel(preset: TransactionPreset): string {
    const p = Number(preset.principal) || 0;
    let principal: string;
    if (p >= 100000) {
      const lakhs = p / 100000;
      principal = `${Number.isInteger(lakhs) ? lakhs : lakhs.toFixed(1)}L`;
    } else if (p >= 1000) {
      const thousands = p / 1000;
      principal = `${Number.isInteger(thousands) ? thousands : thousands.toFixed(1)}K`;
    } else {
      principal = p.toString();
    }
    return `${principal} | ${preset.interest}`;
  }
}
