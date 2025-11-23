// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import PropTypes from 'prop-types';
import React from 'react';

import ConfirmModal from '../widgets/confirmation_modal.tsx';

import MentionGroup from './mention_group';
import AddMentionGroup from './add_mention_group.jsx';

export default class MentionGroupsSettings extends React.Component {
    static propTypes = {
        id: PropTypes.string.isRequired,
        label: PropTypes.string.isRequired,
        helpText: PropTypes.node,
        value: PropTypes.any,
        disabled: PropTypes.bool.isRequired,
        config: PropTypes.object.isRequired,
        currentState: PropTypes.object.isRequired,
        license: PropTypes.object.isRequired,
        setByEnv: PropTypes.bool.isRequired,
        onChange: PropTypes.func.isRequired,
        registerSaveAction: PropTypes.func.isRequired,
        setSaveNeeded: PropTypes.func.isRequired,
        unRegisterSaveAction: PropTypes.func.isRequired,
    };

    constructor(props) {
        super(props);

        this.state = {
            groups: this.initGroups(props.value),
            showDeleteModal: false,
            deleteModalData: {},
        };
    }

    initGroups(groups) {
        if (!groups) {
            return new Map();
        }

        return new Map(groups.map((g, index) => [index, g]));
    }

    getGroupsList() {
        if (this.state.groups.size === 0) {
            return (
                <div style={styles.alertDiv}>
                    <div style={styles.alertText}>{'You have no mention groups yet.'}</div>
                </div>
            );
        }

        return Array.from(this.state.groups, ([key, value]) => {
            return (
                <MentionGroup
                    key={key}
                    id={key}
                    groupName={value.group_name}
                    displayName={value.display_name}
                    users={value.user_ids}
                    onChange={this.handleChange}
                    onDelete={this.triggerDeleteModal}
                />
            );
        });
    }

    triggerDeleteModal = (id) => {
        this.setState({
            showDeleteModal: true,
            deleteModalData: {
                id,
                groupName: Array.from(this.state.groups.values())[id].group_name,
            },
        });
    };

    handleDelete = (id) => {
        this.state.groups.delete(id);
        this.props.onChange(this.props.id, Array.from(this.state.groups.values()));
        this.props.setSaveNeeded();
        this.setState({showDeleteModal: false});
    };

    handleChange = ({id, groupName, displayName, users}) => {
        let userIds = [];
        if (users) {
            userIds = users.map((v) => {
                if (v.id) {
                    return v.id;
                }
                return v;
            });
        }

        this.state.groups.set(id, {
            group_name: groupName,
            display_name: displayName,
            user_ids: userIds,
        });

        this.props.onChange(this.props.id, Array.from(this.state.groups.values()));
        this.props.setSaveNeeded();
    };

    render() {
        return (
            <div>
                <strong>{'Mention Groups'}</strong>
                <div style={styles.helpText}>
                    {'Create groups that can be mentioned using @groupname format. Only system admins can manage groups.'}
                </div>
                <div>
                    {this.getGroupsList()}
                    <AddMentionGroup
                        onChange={this.handleChange}
                        id={this.state.groups.size}
                    />
                </div>
                <ConfirmModal
                    show={this.state.showDeleteModal}
                    title={'Delete Mention Group'}
                    message={
                        'Are you sure you want to remove the group: "@' +
                        this.state.deleteModalData.groupName + '" ?'
                    }
                    confirmButtonText={'Remove Group'}
                    onConfirm={() => {
                        this.handleDelete(this.state.deleteModalData.id);
                    }}
                    onCancel={() => this.setState({showDeleteModal: false})}
                />
            </div>
        );
    }
}

const styles = {
    alertDiv: {
        borderRadius: '4px',
        backgroundColor: 'rgba(0, 0, 0, .04)',
        padding: '12px',
        margin: '8px 0',
    },
    alertText: {
        opacity: '0.6',
    },
    helpText: {
        fontSize: '13px',
        color: 'rgba(0, 0, 0, 0.6)',
        marginBottom: '10px',
    },
};
