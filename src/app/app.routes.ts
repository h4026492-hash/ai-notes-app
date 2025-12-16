import { Routes } from '@angular/router';
import { NoteList } from './features/notes/note-list/note-list';
import { NoteEditor } from './features/notes/note-editor/note-editor';
import { DailyDashboard } from './features/dashboard/daily-dashboard/daily-dashboard';
import { CalendarView } from './features/calendar/calendar-view/calendar-view';
import { WeeklySummaryComponent } from './features/weekly/weekly-summary/weekly-summary';
import { ClusterViewComponent } from './features/clusters/cluster-view/cluster-view';
import { TasksComponent } from './features/tasks/tasks';
import { SettingsComponent } from './features/settings/settings';
import { GraphComponent } from './features/graph/graph.component';
import { Planner } from './features/planner/planner/planner';

export const routes: Routes = [
	{ path: '', redirectTo: 'dashboard', pathMatch: 'full' },
	{ path: 'dashboard', component: DailyDashboard },
		{ path: 'planner', component: Planner },
	{ path: 'notes', component: NoteList },
	{ path: 'edit', component: NoteEditor },
	{ path: 'note-by-title', component: NoteEditor },
	{ path: 'calendar', component: CalendarView },
	{ path: 'weekly-summary', component: WeeklySummaryComponent },
	{ path: 'clusters', component: ClusterViewComponent },
	{ path: 'graph', component: GraphComponent },
	{ path: 'tasks', component: TasksComponent },
	{ path: 'settings', component: SettingsComponent },
];
