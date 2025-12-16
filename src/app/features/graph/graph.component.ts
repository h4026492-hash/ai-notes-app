import { Component, AfterViewInit, ElementRef, ViewChild, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Network } from 'vis-network';

@Component({
  selector: 'app-graph',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './graph.component.html',
  styleUrls: ['./graph.component.css']
})
export class GraphComponent implements AfterViewInit, OnDestroy {
  @ViewChild('graphContainer') graphContainer!: ElementRef;
  
  private network: Network | null = null;
  loading = true;
  error = '';
  private readonly isBrowser = typeof window !== 'undefined';

  constructor(private http: HttpClient, private router: Router) {}

  ngAfterViewInit() {
    if (!this.isBrowser) {
      this.loading = false;
      return;
    }
    this.loadGraph();
  }

  ngOnDestroy() {
    if (this.network) {
      this.network.destroy();
    }
  }

  loadGraph() {
    if (!this.isBrowser) return;
    this.http.get<any>('http://localhost:3001/api/graph').subscribe({
      next: (data) => {
        this.renderGraph(data.notes, data.links);
        this.loading = false;
      },
      error: (err) => {
        console.error('Failed to load graph:', err);
        this.error = 'Failed to load knowledge graph. Make sure the backend is running.';
        this.loading = false;
      }
    });
  }

  renderGraph(notes: any[], links: any[]) {
    if (!this.graphContainer) return;

    // Create nodes from notes
    const nodes = notes.map(note => ({
      id: note.id,
      label: (note.title || 'Untitled').substring(0, 30),
      title: note.title || 'Untitled', // Tooltip
      color: {
        background: note.tags && note.tags.length > 0 ? '#7c3aed' : '#3b82f6',
        border: '#00eaff',
        highlight: {
          background: '#00eaff',
          border: '#00eaff'
        }
      },
      font: {
        color: '#ffffff',
        size: 14
      },
      shape: 'dot',
      size: 20
    }));

    // Create edges from smart links
    const edges: any[] = [];
    links.forEach(link => {
      if (link.links && Array.isArray(link.links)) {
        link.links.forEach((target: any) => {
          edges.push({
            from: link.noteId,
            to: target.noteId,
            value: target.similarity,
            title: `Similarity: ${target.similarity.toFixed(2)}`,
            color: {
              color: 'rgba(0, 234, 255, 0.3)',
              highlight: 'rgba(0, 234, 255, 0.8)'
            },
            width: Math.max(1, target.similarity * 3)
          });
        });
      }
    });

    // Configure network options
    const options = {
      nodes: {
        borderWidth: 2,
        shadow: true
      },
      edges: {
        smooth: {
          enabled: true,
          type: 'continuous',
          roundness: 0.5
        },
        arrows: {
          to: {
            enabled: false
          }
        }
      },
      physics: {
        enabled: true,
        stabilization: {
          enabled: true,
          iterations: 200
        },
        barnesHut: {
          gravitationalConstant: -2000,
          centralGravity: 0.3,
          springLength: 150,
          springConstant: 0.04
        }
      },
      interaction: {
        hover: true,
        tooltipDelay: 200,
        hideEdgesOnDrag: true,
        dragNodes: true,
        dragView: true,
        zoomView: true
      }
    };

    // Create network
    this.network = new Network(
      this.graphContainer.nativeElement,
      { nodes, edges },
      options
    );

    // Handle node clicks
    this.network.on('click', (params) => {
      if (params.nodes.length > 0) {
        const noteId = params.nodes[0];
        const note = notes.find(n => n.id === noteId);
        if (note) {
          this.router.navigate(['/edit'], { state: note });
        }
      }
    });

    // Handle double click to fit
    this.network.on('doubleClick', () => {
      this.network?.fit();
    });
  }
}
