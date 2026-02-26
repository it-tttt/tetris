import { Entity } from "@galacean/engine";

/**
 * 通用对象池
 */
export class ObjectPool<T extends Entity> {
  private pool: T[] = [];
  private createFn: () => T;
  private resetFn: (obj: T) => void;
  private initialSize: number;
  private initialized: boolean = false;

  constructor(
    createFn: () => T,
    resetFn: (obj: T) => void,
    initialSize: number = 10
  ) {
    this.createFn = createFn;
    this.resetFn = resetFn;
    this.initialSize = initialSize;
  }

  // 延迟初始化
  private initialize(): void {
    if (this.initialized) return;
    this.initialized = true;
    
    for (let i = 0; i < this.initialSize; i++) {
      const obj = this.createFn();
      obj.isActive = false;
      this.pool.push(obj);
    }
  }

  // 获取对象
  get(): T {
    this.initialize();
    
    let obj: T;
    if (this.pool.length > 0) {
      obj = this.pool.pop()!;
    } else {
      obj = this.createFn();
    }
    
    this.resetFn(obj);
    obj.isActive = true;
    
    return obj;
  }

  // 归还对象
  return(obj: T): void {
    obj.isActive = false;
    obj.transform.setPosition(0, -1000, 0);
    this.pool.push(obj);
  }

  // 批量归还
  returnAll(objects: T[]): void {
    objects.forEach(obj => this.return(obj));
  }

  // 清空对象池
  clear(): void {
    this.pool.forEach(obj => obj.destroy());
    this.pool = [];
    this.initialized = false;
  }
}
