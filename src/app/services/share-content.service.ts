import { Injectable } from '@angular/core';
import { Share } from '@capacitor/share';
import { CommonService } from './common.service';

@Injectable({
  providedIn: 'root',
})
export class ShareContentService {
  constructor(private commonService: CommonService) {}

  async shareText(content: string) {
    try {
      await Share.share({ text: content });
      return;
    } catch (err: any) {
      const msg = String(err?.message || err || '').toLowerCase();
      if (err?.name === 'AbortError' || msg.includes('cancel')) {
        return;
      }

      const cb = navigator.clipboard;
      if (!cb) {
        this.commonService.presentToast(
          'Sharing is unavailable on this device.',
          'warningToastClass',
          'alert-circle-outline',
        );
        return;
      }

      try {
        await cb.writeText(content);
        this.commonService.presentToast(
          'The data has been copied to the clipboard successfully.',
        );
      } catch {
        this.commonService.presentToast(
          'Unable to copy to clipboard.',
          'failedToastClass',
          'alert-circle-outline',
        );
      }
    }
  }
}
