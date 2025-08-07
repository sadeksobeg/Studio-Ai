import { Injectable } from '@angular/core';
import { BehaviorSubject, interval, Subscription } from 'rxjs';
import { debounceTime, filter } from 'rxjs/operators';

/**
 * Professional Auto-save Service
 * Handles automatic project saving every 30 seconds and on changes
 */
@Injectable({
  providedIn: 'root'
})
export class AutosaveService {
  private readonly AUTOSAVE_INTERVAL = 30000; // 30 seconds
  private readonly STORAGE_KEY = 'video_editor_projects';
  
  // Auto-save state
  private autosaveEnabled = true;
  private autosaveSubscription: Subscription | null = null;
  private changeSubject = new BehaviorSubject<any>(null);
  private lastSaveTime = 0;
  
  // Project data
  private currentProject: any = null;
  private projectHistory: any[] = [];
  private maxHistorySize = 50;

  // Status observables
  public readonly isSaving$ = new BehaviorSubject<boolean>(false);
  public readonly lastSaved$ = new BehaviorSubject<Date | null>(null);
  public readonly saveStatus$ = new BehaviorSubject<'idle' | 'saving' | 'saved' | 'error'>('idle');

  constructor() {
    this.initializeAutosave();
    this.loadProjectsFromStorage();
  }

  /**
   * Initialize auto-save functionality
   */
  private initializeAutosave(): void {
    // Auto-save on interval
    this.autosaveSubscription = interval(this.AUTOSAVE_INTERVAL)
      .pipe(filter(() => this.autosaveEnabled && this.currentProject !== null))
      .subscribe(() => {
        this.performAutosave();
      });

    // Auto-save on changes (debounced)
    this.changeSubject
      .pipe(
        debounceTime(5000), // Wait 5 seconds after last change
        filter(project => project !== null && this.autosaveEnabled)
      )
      .subscribe(project => {
        this.performAutosave();
      });

    // Save on page unload
    window.addEventListener('beforeunload', () => {
      if (this.currentProject) {
        this.saveProjectSync();
      }
    });
  }

  /**
   * Set current project for auto-saving
   */
  setCurrentProject(project: any): void {
    this.currentProject = { ...project };
    this.addToHistory(project);
    this.notifyChange(project);
  }

  /**
   * Notify of project changes
   */
  notifyChange(project: any): void {
    this.currentProject = { ...project };
    this.changeSubject.next(project);
  }

  /**
   * Perform auto-save operation
   */
  private async performAutosave(): Promise<void> {
    if (!this.currentProject || this.isSaving$.value) return;

    try {
      this.isSaving$.next(true);
      this.saveStatus$.next('saving');

      await this.saveProject(this.currentProject);

      this.lastSaveTime = Date.now();
      this.lastSaved$.next(new Date());
      this.saveStatus$.next('saved');

      console.log('Auto-save completed at', new Date().toLocaleTimeString());

      // Reset status after 3 seconds
      setTimeout(() => {
        if (this.saveStatus$.value === 'saved') {
          this.saveStatus$.next('idle');
        }
      }, 3000);

    } catch (error) {
      console.error('Auto-save failed:', error);
      this.saveStatus$.next('error');
      
      // Reset error status after 5 seconds
      setTimeout(() => {
        if (this.saveStatus$.value === 'error') {
          this.saveStatus$.next('idle');
        }
      }, 5000);
    } finally {
      this.isSaving$.next(false);
    }
  }

  /**
   * Save project to storage
   */
  private async saveProject(project: any): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        const projectData = {
          ...project,
          id: project.id || this.generateProjectId(),
          lastModified: new Date().toISOString(),
          version: (project.version || 0) + 1
        };

        // Save to localStorage
        const projects = this.getStoredProjects();
        const existingIndex = projects.findIndex(p => p.id === projectData.id);
        
        if (existingIndex >= 0) {
          projects[existingIndex] = projectData;
        } else {
          projects.push(projectData);
        }

        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(projects));
        
        // Update current project
        this.currentProject = projectData;
        
        resolve();
      } catch (error) {
        reject(error);
      }
    });
  }

  /**
   * Synchronous save for page unload
   */
  private saveProjectSync(): void {
    if (!this.currentProject) return;

    try {
      const projectData = {
        ...this.currentProject,
        lastModified: new Date().toISOString(),
        version: (this.currentProject.version || 0) + 1
      };

      const projects = this.getStoredProjects();
      const existingIndex = projects.findIndex(p => p.id === projectData.id);
      
      if (existingIndex >= 0) {
        projects[existingIndex] = projectData;
      } else {
        projects.push(projectData);
      }

      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(projects));
    } catch (error) {
      console.error('Sync save failed:', error);
    }
  }

  /**
   * Manual save project
   */
  async saveProjectManually(project?: any): Promise<void> {
    const projectToSave = project || this.currentProject;
    if (!projectToSave) throw new Error('No project to save');

    this.currentProject = projectToSave;
    await this.performAutosave();
  }

  /**
   * Load all projects from storage
   */
  loadProjectsFromStorage(): any[] {
    return this.getStoredProjects();
  }

  /**
   * Load specific project
   */
  loadProject(projectId: string): any | null {
    const projects = this.getStoredProjects();
    return projects.find(p => p.id === projectId) || null;
  }

  /**
   * Delete project
   */
  deleteProject(projectId: string): void {
    const projects = this.getStoredProjects();
    const filteredProjects = projects.filter(p => p.id !== projectId);
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(filteredProjects));
  }

  /**
   * Get stored projects from localStorage
   */
  private getStoredProjects(): any[] {
    try {
      const stored = localStorage.getItem(this.STORAGE_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch (error) {
      console.error('Error loading projects from storage:', error);
      return [];
    }
  }

  /**
   * Generate unique project ID
   */
  private generateProjectId(): string {
    return `project_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Add project to history for undo/redo
   */
  private addToHistory(project: any): void {
    const historyEntry = {
      ...project,
      timestamp: Date.now()
    };

    this.projectHistory.push(historyEntry);
    
    // Limit history size
    if (this.projectHistory.length > this.maxHistorySize) {
      this.projectHistory.shift();
    }
  }

  /**
   * Undo last change
   */
  undo(): any | null {
    if (this.projectHistory.length < 2) return null;
    
    // Remove current state and get previous
    this.projectHistory.pop();
    const previousState = this.projectHistory[this.projectHistory.length - 1];
    
    if (previousState) {
      this.currentProject = { ...previousState };
      return this.currentProject;
    }
    
    return null;
  }

  /**
   * Get project history
   */
  getHistory(): any[] {
    return [...this.projectHistory];
  }

  /**
   * Clear project history
   */
  clearHistory(): void {
    this.projectHistory = [];
  }

  /**
   * Enable/disable auto-save
   */
  setAutosaveEnabled(enabled: boolean): void {
    this.autosaveEnabled = enabled;
    console.log(`Auto-save ${enabled ? 'enabled' : 'disabled'}`);
  }

  /**
   * Check if auto-save is enabled
   */
  isAutosaveEnabled(): boolean {
    return this.autosaveEnabled;
  }

  /**
   * Get time since last save
   */
  getTimeSinceLastSave(): number {
    return this.lastSaveTime ? Date.now() - this.lastSaveTime : 0;
  }

  /**
   * Export project as JSON
   */
  exportProject(project?: any): string {
    const projectToExport = project || this.currentProject;
    if (!projectToExport) throw new Error('No project to export');

    return JSON.stringify(projectToExport, null, 2);
  }

  /**
   * Import project from JSON
   */
  importProject(jsonData: string): any {
    try {
      const project = JSON.parse(jsonData);
      project.id = this.generateProjectId(); // Generate new ID
      project.lastModified = new Date().toISOString();
      project.version = 1;
      
      this.setCurrentProject(project);
      return project;
    } catch (error) {
      throw new Error('Invalid project data');
    }
  }

  /**
   * Get storage usage information
   */
  getStorageInfo(): { used: number; available: number; projects: number } {
    const projects = this.getStoredProjects();
    const dataSize = JSON.stringify(projects).length;
    
    return {
      used: dataSize,
      available: 5 * 1024 * 1024 - dataSize, // Assume 5MB localStorage limit
      projects: projects.length
    };
  }

  /**
   * Cleanup old projects
   */
  cleanupOldProjects(daysOld: number = 30): void {
    const cutoffDate = Date.now() - (daysOld * 24 * 60 * 60 * 1000);
    const projects = this.getStoredProjects();
    
    const recentProjects = projects.filter(project => {
      const lastModified = new Date(project.lastModified).getTime();
      return lastModified > cutoffDate;
    });
    
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(recentProjects));
    console.log(`Cleaned up ${projects.length - recentProjects.length} old projects`);
  }

  /**
   * Destroy service and cleanup
   */
  destroy(): void {
    if (this.autosaveSubscription) {
      this.autosaveSubscription.unsubscribe();
    }
    
    // Final save
    if (this.currentProject) {
      this.saveProjectSync();
    }
  }
}
