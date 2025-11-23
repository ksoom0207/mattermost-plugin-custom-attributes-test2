package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"sync"

	"github.com/mattermost/mattermost/server/public/model"
	"github.com/mattermost/mattermost/server/public/plugin"
)

type Plugin struct {
	plugin.MattermostPlugin

	// configuration is the active plugin configuration. Consult getConfiguration and
	// setConfiguration for usage.
	configuration *configuration

	// configurationLock synchronizes access to the configuration.
	configurationLock sync.RWMutex
}

func (p *Plugin) ServeHTTP(c *plugin.Context, w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("Mattermost-User-ID")
	if userID == "" {
		http.Error(w, "Not authorized", http.StatusUnauthorized)
		return
	}

	switch path := r.URL.Path; path {
	case "/api/v1/attributes":
		p.handleGetAttributes(w, r)
		return
	case "/api/v1/mention-groups":
		p.handleMentionGroups(w, r, userID)
		return
	default:
		http.NotFound(w, r)
	}
}

func (p *Plugin) handleGetAttributes(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.NotFound(w, r)
		return
	}

	config := p.getConfiguration()
	if !config.IsValid() {
		http.Error(w, "Not configured", http.StatusNotImplemented)
		return
	}

	userID := r.URL.Query().Get("user_id")

	if userID == "" {
		http.Error(w, "Missing user_id", http.StatusBadRequest)
		return
	}

	attributes := []string{}
	usersTeams, _ := p.API.GetTeamsForUser(userID)
	usersGroups, _ := p.API.GetGroupsForUser(userID)
	for _, ca := range config.CustomAttributes {
		if ca.UserIDs == nil && ca.TeamIDs == nil && ca.GroupIDs == nil {
			continue
		}
		if sliceContainsString(ca.UserIDs, userID) || sliceContainsUserTeam(ca.TeamIDs, usersTeams) || sliceContainsUserGroup(ca.GroupIDs, usersGroups) {
			attributes = append(attributes, ca.Name)
		}
	}

	b, jsonErr := json.Marshal(attributes)
	if jsonErr != nil {
		http.Error(w, "Error encoding json", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_, err := w.Write(b)
	if err != nil {
		p.API.LogError("failed to write http response", err.Error())
	}
}

func sliceContainsString(arr []string, str string) bool {
	for _, a := range arr {
		if a == str {
			return true
		}
	}
	return false
}

func sliceContainsUserTeam(arr []string, userTeams []*model.Team) bool {
	for _, a := range arr {
		for _, userTeam := range userTeams {
			if a == userTeam.Id {
				return true
			}
		}
	}
	return false
}

func sliceContainsUserGroup(arr []string, userGroups []*model.Group) bool {
	for _, a := range arr {
		for _, userGroup := range userGroups {
			if a == userGroup.Id {
				return true
			}
		}
	}
	return false
}

// MessageWillBePosted is invoked when a message is posted by a user before it is committed
// to the database. This hook is used to detect @groupname mentions and notify group members.
func (p *Plugin) MessageWillBePosted(c *plugin.Context, post *model.Post) (*model.Post, string) {
	config := p.getConfiguration()
	if config.MentionGroups == nil || len(config.MentionGroups) == 0 {
		return post, ""
	}

	// Find all group mentions in the message
	groupMentions := p.findGroupMentions(post.Message, config.MentionGroups)
	if len(groupMentions) == 0 {
		return post, ""
	}

	// Send notifications to group members
	go p.notifyGroupMembers(post, groupMentions)

	return post, ""
}

// findGroupMentions scans the message for @groupname patterns
func (p *Plugin) findGroupMentions(message string, groups []MentionGroup) []MentionGroup {
	var mentions []MentionGroup

	for _, group := range groups {
		// Check for @groupname pattern
		pattern := "@" + group.GroupName
		if containsString(message, pattern) {
			mentions = append(mentions, group)
		}
	}

	return mentions
}

// notifyGroupMembers sends notifications to all members of the mentioned groups
func (p *Plugin) notifyGroupMembers(post *model.Post, groups []MentionGroup) {
	notifiedUsers := make(map[string]bool)

	for _, group := range groups {
		for _, userID := range group.UserIDs {
			// Skip if already notified (in case user is in multiple groups)
			if notifiedUsers[userID] {
				continue
			}

			// Skip if the user is the author of the post
			if userID == post.UserId {
				continue
			}

			// Create a notification for the user
			p.API.SendEphemeralPost(userID, &model.Post{
				ChannelId: post.ChannelId,
				Message:   "You were mentioned as part of @" + group.GroupName,
				RootId:    post.RootId,
			})

			notifiedUsers[userID] = true
		}
	}
}

// containsString checks if a string contains a substring
func containsString(str, substr string) bool {
	return len(str) >= len(substr) && (str == substr ||
		(len(str) > len(substr) &&
			(str[:len(substr)] == substr ||
				str[len(str)-len(substr):] == substr ||
				containsStringHelper(str, substr))))
}

func containsStringHelper(str, substr string) bool {
	for i := 0; i <= len(str)-len(substr); i++ {
		if str[i:i+len(substr)] == substr {
			return true
		}
	}
	return false
}

// OnActivate is invoked when the plugin is activated
func (p *Plugin) OnActivate() error {
	// Register slash command
	if err := p.API.RegisterCommand(&model.Command{
		Trigger:          "mention-group",
		AutoComplete:     true,
		AutoCompleteDesc: "Mention a group of users",
		AutoCompleteHint: "@groupname [message]",
		DisplayName:      "Mention Group",
		Description:      "Send a notification to all members of a group",
	}); err != nil {
		return err
	}

	return nil
}

// ExecuteCommand executes a slash command
func (p *Plugin) ExecuteCommand(c *plugin.Context, args *model.CommandArgs) (*model.CommandResponse, *model.AppError) {
	trigger := strings.TrimPrefix(strings.Fields(args.Command)[0], "/")

	switch trigger {
	case "mention-group":
		return p.executeMentionGroupCommand(args)
	default:
		return &model.CommandResponse{
			ResponseType: model.CommandResponseTypeEphemeral,
			Text:         fmt.Sprintf("Unknown command: %s", trigger),
		}, nil
	}
}

// executeMentionGroupCommand handles the /mention-group command
func (p *Plugin) executeMentionGroupCommand(args *model.CommandArgs) (*model.CommandResponse, *model.AppError) {
	config := p.getConfiguration()

	// Parse command arguments
	parts := strings.Fields(args.Command)
	if len(parts) < 2 {
		return &model.CommandResponse{
			ResponseType: model.CommandResponseTypeEphemeral,
			Text:         "Usage: /mention-group @groupname [message]",
		}, nil
	}

	groupName := strings.TrimPrefix(parts[1], "@")
	message := ""
	if len(parts) > 2 {
		message = strings.Join(parts[2:], " ")
	}

	// Find the group
	var foundGroup *MentionGroup
	for i, group := range config.MentionGroups {
		if group.GroupName == groupName {
			foundGroup = &config.MentionGroups[i]
			break
		}
	}

	if foundGroup == nil {
		return &model.CommandResponse{
			ResponseType: model.CommandResponseTypeEphemeral,
			Text:         fmt.Sprintf("Group @%s not found", groupName),
		}, nil
	}

	// Create a post with the group mention
	fullMessage := fmt.Sprintf("@%s %s", groupName, message)
	post := &model.Post{
		UserId:    args.UserId,
		ChannelId: args.ChannelId,
		Message:   fullMessage,
	}

	// Create the post
	if _, err := p.API.CreatePost(post); err != nil {
		return &model.CommandResponse{
			ResponseType: model.CommandResponseTypeEphemeral,
			Text:         "Failed to send group mention",
		}, nil
	}

	return &model.CommandResponse{}, nil
}

// handleMentionGroups handles CRUD operations for mention groups
func (p *Plugin) handleMentionGroups(w http.ResponseWriter, r *http.Request, userID string) {
	switch r.Method {
	case http.MethodGet:
		p.handleGetMentionGroups(w, r)
	case http.MethodPost:
		p.handleCreateMentionGroup(w, r, userID)
	case http.MethodPut:
		p.handleUpdateMentionGroup(w, r, userID)
	case http.MethodDelete:
		p.handleDeleteMentionGroup(w, r, userID)
	default:
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
	}
}

// handleGetMentionGroups retrieves all mention groups
func (p *Plugin) handleGetMentionGroups(w http.ResponseWriter, r *http.Request) {
	config := p.getConfiguration()

	groups := config.MentionGroups
	if groups == nil {
		groups = []MentionGroup{}
	}

	b, err := json.Marshal(groups)
	if err != nil {
		http.Error(w, "Error encoding json", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	if _, err := w.Write(b); err != nil {
		p.API.LogError("failed to write http response", err.Error())
	}
}

// handleCreateMentionGroup creates a new mention group
func (p *Plugin) handleCreateMentionGroup(w http.ResponseWriter, r *http.Request, userID string) {
	if !p.isSystemAdmin(userID) {
		http.Error(w, "Only system admins can create groups", http.StatusForbidden)
		return
	}

	var group MentionGroup
	if err := json.NewDecoder(r.Body).Decode(&group); err != nil {
		http.Error(w, "Invalid request body", http.StatusBadRequest)
		return
	}

	// Set metadata
	group.CreatedBy = userID
	group.CreatedAt = model.GetMillis()

	// Get current config
	config := p.getConfiguration().Clone()

	// Check if group name already exists
	for _, g := range config.MentionGroups {
		if g.GroupName == group.GroupName {
			http.Error(w, "Group name already exists", http.StatusConflict)
			return
		}
	}

	// Add new group
	config.MentionGroups = append(config.MentionGroups, group)

	// Save configuration
	if err := p.saveConfiguration(config); err != nil {
		http.Error(w, "Failed to save configuration", http.StatusInternalServerError)
		return
	}

	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(group)
}

// handleUpdateMentionGroup updates an existing mention group
func (p *Plugin) handleUpdateMentionGroup(w http.ResponseWriter, r *http.Request, userID string) {
	if !p.isSystemAdmin(userID) {
		http.Error(w, "Only system admins can update groups", http.StatusForbidden)
		return
	}

	var updatedGroup MentionGroup
	if err := json.NewDecoder(r.Body).Decode(&updatedGroup); err != nil {
		http.Error(w, "Invalid request body", http.StatusBadRequest)
		return
	}

	// Get current config
	config := p.getConfiguration().Clone()

	// Find and update the group
	found := false
	for i, g := range config.MentionGroups {
		if g.GroupName == updatedGroup.GroupName {
			// Preserve original metadata
			updatedGroup.CreatedBy = g.CreatedBy
			updatedGroup.CreatedAt = g.CreatedAt
			config.MentionGroups[i] = updatedGroup
			found = true
			break
		}
	}

	if !found {
		http.Error(w, "Group not found", http.StatusNotFound)
		return
	}

	// Save configuration
	if err := p.saveConfiguration(config); err != nil {
		http.Error(w, "Failed to save configuration", http.StatusInternalServerError)
		return
	}

	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(updatedGroup)
}

// handleDeleteMentionGroup deletes a mention group
func (p *Plugin) handleDeleteMentionGroup(w http.ResponseWriter, r *http.Request, userID string) {
	if !p.isSystemAdmin(userID) {
		http.Error(w, "Only system admins can delete groups", http.StatusForbidden)
		return
	}

	groupName := r.URL.Query().Get("group_name")
	if groupName == "" {
		http.Error(w, "Missing group_name parameter", http.StatusBadRequest)
		return
	}

	// Get current config
	config := p.getConfiguration().Clone()

	// Find and remove the group
	found := false
	newGroups := []MentionGroup{}
	for _, g := range config.MentionGroups {
		if g.GroupName == groupName {
			found = true
			continue
		}
		newGroups = append(newGroups, g)
	}

	if !found {
		http.Error(w, "Group not found", http.StatusNotFound)
		return
	}

	config.MentionGroups = newGroups

	// Save configuration
	if err := p.saveConfiguration(config); err != nil {
		http.Error(w, "Failed to save configuration", http.StatusInternalServerError)
		return
	}

	w.WriteHeader(http.StatusOK)
}

// isSystemAdmin checks if a user is a system admin
func (p *Plugin) isSystemAdmin(userID string) bool {
	user, err := p.API.GetUser(userID)
	if err != nil {
		return false
	}
	return strings.Contains(user.Roles, "system_admin")
}

// saveConfiguration saves the plugin configuration
func (p *Plugin) saveConfiguration(config *configuration) error {
	// Convert to map for saving
	configMap := map[string]interface{}{
		"CustomAttributes": config.CustomAttributes,
		"MentionGroups":    config.MentionGroups,
	}

	if err := p.API.SavePluginConfig(configMap); err != nil {
		return err
	}

	p.setConfiguration(config)
	return nil
}
