package service

import (
	"log/slog"

	"github.com/multica-ai/multica/server/internal/agentsecret"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

// agentSecrets is the codec the server loaded at startup. Model choice reads
// an agent's custom_args from plain functions that only see a db.Agent, so the
// codec is held here rather than threaded through every caller. Nil keeps
// plaintext storage: Read then returns the plaintext column as stored.
var agentSecrets *agentsecret.Codec

// SetAgentSecrets hands the startup codec to the model-choice code.
func SetAgentSecrets(c *agentsecret.Codec) { agentSecrets = c }

// agentCustomArgsRaw is the agent's effective custom_args JSON: the sealed
// value when present, otherwise the plaintext column. A sealed value that
// cannot be opened reads as unset, so the choice falls back to the row's own
// args instead of running with the '[]' placeholder as if it were real.
func agentCustomArgsRaw(agent db.Agent) []byte {
	raw, err := agentSecrets.Read(agentsecret.FieldAgentCustomArgs, agent.WorkspaceID, agent.CustomArgs, agent.CustomArgsSealed)
	if err != nil {
		slog.Warn("model choice: agent custom_args cannot be opened",
			"agent_id", util.UUIDToString(agent.ID), "error", err)
		return nil
	}
	return raw
}
