import {projectAssets} from '../projectFiles'
import {sliceLayers} from '../layers'
import {duration,type Project, type Scene} from '../types'

// Snapshots share immutable scenes and original blobs. Seeking never creates an undo step.
export class Session {
  private past: Project[] = []
  private future: Project[] = []
  constructor(public project: Project) {}
  get canUndo() { return this.past.length > 0 }
  get canRedo() { return this.future.length > 0 }
  go(index: number, time = 0) {
    this.project = {...this.project, index, time: Math.min(this.project.scenes[index].length, Math.max(0, time))}
  }
  edit(p: Project) {
    if (p.layers?.length && duration(p)<duration(this.project)) {
      p={...p,layers:sliceLayers(p,0,duration(p))}
    }
    projectAssets(p)
    this.past.push(this.project)
    if (this.past.length > 50) this.past.shift()
    this.future = []
    this.project = p
  }
  update(scene: Scene) {
    const {index, scenes, time} = this.project
    if (scenes[index].id !== scene.id) throw Error('장면이 바뀌었어요. 자료를 다시 골라요.')
    this.edit({...this.project, scenes: scenes.map((s, i) => i === index ? scene : s), time: Math.min(scene.length, time)})
  }
  undo() {
    if (this.canUndo) {
      this.future.push(this.project)
      this.project = this.past.pop()!
    }
  }
  redo() {
    if (this.canRedo) {
      this.past.push(this.project)
      this.project = this.future.pop()!
    }
  }
  move(from: number, index: number) {
    const scenes = [...this.project.scenes]
    scenes.splice(index, 0, ...scenes.splice(from, 1))
    this.edit({...this.project, scenes, index, time: from === this.project.index ? this.project.time : 0})
  }
  remove() {
    const p = this.project
    if (p.scenes.length < 2) return
    const scenes = p.scenes.filter((_, i) => i !== p.index)
    this.edit({...p, scenes, index: Math.min(p.index, scenes.length - 1), time: 0})
  }
}

export function availableName(name: string, others: string[]) {
  if (!others.includes(name)) return name
  const base = name.replace(/ \d+$/, '').slice(0, 90)
  let n = 2
  while (others.includes(base + ' ' + n)) n++
  return base + ' ' + n
}

// One transaction at a time. A failed write must not poison retries.
export class Saves {
  private tail = Promise.resolve()
  constructor(private persist: (project: Project) => Promise<void>) {}
  write(project: Project) {
    const next = this.tail.then(() => this.persist(project))
    this.tail = next.catch(() => {})
    return next
  }
}
