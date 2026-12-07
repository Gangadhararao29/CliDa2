import { Component, OnDestroy, OnInit } from '@angular/core';
import { Subscription } from 'rxjs';
import { NotificationService } from '../services/notification.service';

@Component({
  selector: 'app-tabs',
  templateUrl: 'tabs.page.html',
  styleUrls: ['tabs.page.scss'],
  standalone: false,
})
export class TabsPage implements OnInit, OnDestroy {
  selectedTab = 'clients-list';
  unreadCount = 0;
  private unreadSub?: Subscription;

  constructor(public notificationService: NotificationService) {}

  ngOnInit() {
    this.unreadSub = this.notificationService.unreadCount$.subscribe(
      (count: number) => {
        this.unreadCount = count;
      },
    );
  }

  ngOnDestroy() {
    this.unreadSub?.unsubscribe();
  }
}
