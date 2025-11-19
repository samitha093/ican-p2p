package pool

import "sync"

// Task defines a unit of work
type Task func()

// Pool is a simple goroutine pool that limits concurrent execution
// to prevent unbounded resource usage under high load
type Pool struct {
	tasks chan Task
	wg    sync.WaitGroup
}

// New creates a new worker pool with the specified number of workers
// size: number of worker goroutines
// The task channel is buffered to size*10 to allow queuing
func New(size int) *Pool {
	p := &Pool{
		tasks: make(chan Task, size*10),
	}

	// Spawn worker goroutines
	for i := 0; i < size; i++ {
		go func() {
			for t := range p.tasks {
				t()
			}
		}()
	}

	return p
}

// Submit queues a task for execution by a worker
// The task will be executed asynchronously by one of the pool workers
func (p *Pool) Submit(t Task) {
	p.wg.Add(1)
	p.tasks <- func() {
		defer p.wg.Done()
		t()
	}
}

// Wait blocks until all submitted tasks have completed
func (p *Pool) Wait() {
	p.wg.Wait()
}

// Close gracefully shuts down the pool
// It waits for all pending tasks to complete and closes the task channel
func (p *Pool) Close() {
	p.Wait()
	close(p.tasks)
}
