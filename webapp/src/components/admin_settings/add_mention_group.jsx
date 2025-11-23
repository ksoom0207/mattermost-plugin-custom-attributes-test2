// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import React from 'react';
import PropTypes from 'prop-types';

import MentionGroup from './mention_group';

export default class AddMentionGroup extends React.Component {
    static propTypes = {
        id: PropTypes.number,
        groupName: PropTypes.string,
        displayName: PropTypes.string,
        users: PropTypes.array,
        onChange: PropTypes.func.isRequired,
    };

    constructor(props) {
        super(props);

        this.state = {
            collapsed: true,
            groupName: this.props.groupName || '',
            displayName: this.props.displayName || '',
            users: this.props.users,
            error: false,
        };
    }

    handleCancel = () => {
        this.setState({
            collapsed: true,
            groupName: '',
            displayName: '',
            users: null,
            error: false,
        });
    };

    onInput = ({groupName, displayName, users}) => {
        this.setState({groupName, displayName, users, error: false});
    };

    handleSave = () => {
        const usersEmpty = !this.state.users || !this.state.users.length;
        const groupNameEmpty = !this.state.groupName || this.state.groupName.trim() === '';

        if (groupNameEmpty || usersEmpty) {
            this.setState({error: true});
            return;
        }

        this.props.onChange({
            id: this.props.id,
            groupName: this.state.groupName,
            displayName: this.state.displayName,
            users: this.state.users,
        });

        this.setState({
            collapsed: true,
            groupName: '',
            displayName: '',
            users: null,
            error: false,
        });
    };

    render() {
        if (this.state.collapsed) {
            return (
                <div>
                    <a
                        style={styles.addLink}
                        onClick={() => {
                            this.setState({collapsed: false});
                        }}
                    >
                        <strong>{'+ Add Mention Group'}</strong>
                    </a>
                </div>
            );
        }

        let errorBanner = null;
        if (this.state.error) {
            errorBanner = (
                <div style={styles.alertDiv}>
                    <p style={styles.alertText}>
                        {'You must provide a group name and at least one user.'}
                    </p>
                </div>
            );
        }

        return (
            <div>
                <MentionGroup
                    id={this.props.id}
                    groupName={this.state.groupName}
                    displayName={this.state.displayName}
                    users={this.state.users}
                    onChange={this.onInput}
                    hideDelete={true}
                />

                <div
                    className='row'
                    style={styles.buttonRow}
                >
                    <div className='col-sm-12'>
                        <button
                            className='btn btn-primary'
                            style={styles.buttonBorder}
                            onClick={this.handleSave}
                        >
                            {'Add Group'}
                        </button>
                        <button
                            className='btn btn-link'
                            onClick={this.handleCancel}
                        >
                            <a style={styles.button}>
                                {'Cancel'}
                            </a>
                        </button>
                    </div>
                </div>
                {errorBanner}
            </div>
        );
    }
}

const styles = {
    buttonRow: {
        marginTop: '8px',
    },
    addLink: {
        cursor: 'pointer',
        color: '#0058CC',
    },
    alertDiv: {
        borderRadius: '4px',
        backgroundColor: '#FEE9E8',
        padding: '12px',
        margin: '8px 0',
    },
    alertText: {
        color: '#EB5757',
        margin: 0,
    },
};
