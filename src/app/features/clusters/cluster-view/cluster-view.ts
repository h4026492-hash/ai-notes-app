import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { NoteService } from '../../../core/services/note.service';
import { AiClusterService } from '../../../core/services/ai-cluster.service';

@Component({
  standalone: true,
  selector: 'app-cluster-view',
  imports: [CommonModule, RouterModule],
  templateUrl: './cluster-view.html',
  styleUrl: './cluster-view.css'
})
export class ClusterViewComponent implements OnInit {

  clusters: any[] = [];
  loading = true;
  selectedCluster: any = null;
  clusterStats: any = {
    totalNotes: 0,
    totalClusters: 0,
    averageClusterSize: 0
  };

  constructor(private notesService: NoteService, private clusterAI: AiClusterService) {}

  ngOnInit() {
    this.notesService.getNotes().subscribe(allNotes => {
      if (allNotes.length === 0) {
        this.clusters = [];
        this.loading = false;
        this.updateStats();
        return;
      }

      this.clusterAI.clusterNotes(allNotes).subscribe(
        (result: any) => {
          this.clusters = (result.clusters || []).map((c: any, idx: number) => ({
            ...c,
            id: idx,
            color: this.getClusterColor(idx),
            size: (c.notes || []).length
          }));
          this.loading = false;
          this.updateStats();
        },
        error => {
          console.error('Error generating clusters:', error);
          this.clusters = [];
          this.loading = false;
          this.updateStats();
        }
      );
    });
  }

  updateStats() {
    this.clusterStats.totalNotes = this.clusters.reduce((sum, c) => sum + (c.notes?.length || 0), 0);
    this.clusterStats.totalClusters = this.clusters.length;
    this.clusterStats.averageClusterSize = this.clusterStats.totalClusters > 0 
      ? Math.round(this.clusterStats.totalNotes / this.clusterStats.totalClusters)
      : 0;
  }

  selectCluster(cluster: any) {
    this.selectedCluster = this.selectedCluster?.id === cluster.id ? null : cluster;
  }

  getClusterColor(index: number): string {
    const colors = [
      '#5ac8fa', // blue
      '#ffa858', // orange
      '#ff6b6b', // red
      '#4ecdc4', // teal
      '#95e1d3', // mint
      '#f38181', // pink
      '#a8e6cf', // light green
      '#ffccbc'  // peach
    ];
    return colors[index % colors.length];
  }

  openCluster(cluster: any) {
    // Navigate to first note in cluster
    if (cluster.notes && cluster.notes.length > 0) {
      console.log('Open cluster:', cluster);
    }
  }
}
