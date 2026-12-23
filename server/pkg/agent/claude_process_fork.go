package agent

import (
	"errors"
	"os"
	"os/exec"
	"sync/atomic"
	"time"
)

// claudeProcessFork bounds how long a one-shot claude may outlive a finished
// turn. The turn is done only once its background tasks have reported back
// (claudeTurn.endIfDoneLocked), but a child the CLI does not track, such as a
// detached `nohup` script, can still hold the process or its stdout open and
// keep an answered run "running" until the run timeout.
type claudeProcessFork struct {
	// stopDone closes when the stop goroutine returns. The stdout reader sets
	// it before procDone closes; it is read only after that.
	stopDone         chan struct{}
	stoppedAfterDone atomic.Bool
}

func (p *claudeProcess) startStopAfterDone() {
	// Without a stdout reader there is no process of ours to stop, and pid 0
	// would address the daemon's own process group.
	if p.procDone == nil || p.cmd == nil || p.cmd.Process == nil || p.cmd.Process.Pid <= 0 {
		return
	}
	p.stopDone = make(chan struct{})
	go func() {
		defer close(p.stopDone)
		timer := time.NewTimer(claudeErrorResultGrace())
		defer timer.Stop()
		select {
		case <-p.procDone:
			return
		case <-timer.C:
		}
		p.stoppedAfterDone.Store(true)
		p.logger.Warn("claude still running after its turn was done; terminating process group", "pid", p.cmd.Process.Pid)
		p.signalProcessTree()
	}()
}

// waitStopAfterDone lets a started stop finish before the run is reported: a
// descendant can outlive the process-group leader. Call it after procDone. A
// pooled process never starts one.
func (p *claudeProcess) waitStopAfterDone() {
	if !p.pooled && p.stopDone != nil {
		<-p.stopDone
	}
}

// dropStopAfterDoneErrors clears the errors our own post-turn stop caused and
// keeps every other read or exit failure.
func (p *claudeProcess) dropStopAfterDoneErrors(scanErr, exitErr error) (error, error) {
	if !p.stoppedAfterDone.Load() {
		return scanErr, exitErr
	}
	var processExit *exec.ExitError
	if errors.As(exitErr, &processExit) || errors.Is(exitErr, exec.ErrWaitDelay) {
		exitErr = nil
	}
	if errors.Is(scanErr, os.ErrClosed) {
		scanErr = nil
	}
	return scanErr, exitErr
}
