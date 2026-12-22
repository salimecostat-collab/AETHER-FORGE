//! AETHER CORE — Central AI Director tool & approval-gate definitions.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum DirectorTool {
    CreateScene,
    CreateObject,
    CreateMaterial,
    GenerateTerrain,
    WriteScript,
    RunTests,
    AnalyzePerformance,
    SuggestPlugin,
    BuildProject,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolCallProposal {
    pub id: String,
    pub tool: DirectorTool,
    pub title: String,
    pub permissions: Vec<String>,
    pub requires_approval: bool,
    pub approved: bool,
}

impl ToolCallProposal {
    pub fn can_execute(&self, granted_permissions: &[String]) -> bool {
        if self.requires_approval && !self.approved {
            return false;
        }
        self.permissions
            .iter()
            .all(|req| granted_permissions.iter().any(|g| g == req))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn blocks_unapproved_or_unpermitted_calls() {
        let mut proposal = ToolCallProposal {
            id: "step_1".into(),
            tool: DirectorTool::CreateObject,
            title: "Spawn Scout Mech".into(),
            permissions: vec!["scene.write".into()],
            requires_approval: true,
            approved: false,
        };
        let perms = vec!["scene.write".into()];
        assert!(!proposal.can_execute(&perms));
        proposal.approved = true;
        assert!(proposal.can_execute(&perms));
        assert!(!proposal.can_execute(&["scene.read".into()]));
    }
}
