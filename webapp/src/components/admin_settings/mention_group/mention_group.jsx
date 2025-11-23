import React from 'react';
import PropTypes from 'prop-types';

import UsersInput from '../users_input';

export default class MentionGroup extends React.Component {
    static propTypes = {
        id: PropTypes.number.isRequired,
        groupName: PropTypes.string.isRequired,
        displayName: PropTypes.string.isRequired,
        users: PropTypes.array,
        hideDelete: PropTypes.bool,
        onDelete: PropTypes.func,
        onChange: PropTypes.func.isRequired,
        actions: PropTypes.shape({
            getProfilesByIds: PropTypes.func.isRequired,
        }).isRequired,
    };

    constructor(props) {
        super(props);

        this.state = {
            groupName: this.props.groupName,
            displayName: this.props.displayName,
            error: null,
        };

        this.initUsers();
    }

    async initUsers() {
        if (!this.props.users || !this.props.users.length) {
            return;
        }

        const profiles = await this.props.actions.getProfilesByIds(this.props.users);
        let users = profiles.data;

        if (users.length !== this.props.users.length) {
            const unknownIds = this.props.users.filter((userId) =>
                !users.find((user) => user.id === userId),
            );
            users = users.concat(unknownIds);
        }

        this.setState({users});
    }

    handleGroupNameInput = (e) => {
        if (!e.target.value || e.target.value.trim() === '') {
            this.setState({error: 'Group name cannot be empty.'});
        } else if (this.state.users && this.state.users.length > 0) {
            this.setState({error: null});
        }

        this.setState({groupName: e.target.value});
        this.props.onChange({
            id: this.props.id,
            groupName: e.target.value,
            displayName: this.state.displayName,
            users: this.state.users,
        });
    };

    handleDisplayNameInput = (e) => {
        this.setState({displayName: e.target.value});
        this.props.onChange({
            id: this.props.id,
            groupName: this.state.groupName,
            displayName: e.target.value,
            users: this.state.users,
        });
    };

    handleUsersInput = (userIds) => {
        const usersEmpty = !userIds || !userIds.length;

        if (usersEmpty) {
            this.setState({error: 'Group must include at least one user.'});
        } else if (this.state.groupName) {
            this.setState({error: null});
        }

        this.setState({users: userIds});
        this.props.onChange({
            id: this.props.id,
            groupName: this.state.groupName,
            displayName: this.state.displayName,
            users: userIds,
        });
    };

    handleDelete = () => {
        this.props.onDelete(this.props.id);
    };

    render() {
        let deleteButton = null;
        if (!this.props.hideDelete) {
            deleteButton = (
                <div className='col-xs-12 col-sm-1'>
                    <a
                        style={styles.deleteIcon}
                        onClick={this.handleDelete}
                    >
                        <i className='fa fa-trash'/>
                    </a>
                </div>
            );
        }

        let errorLabel = null;
        if (this.state.error) {
            errorLabel = this.state.error;
        }

        return (
            <div style={styles.groupRow}>
                <div className='row'>
                    <div className='col-xs-12 col-sm-3'>
                        <input
                            id={`groupName-${this.props.id}`}
                            className='form-control'
                            type='text'
                            placeholder='Group Name (e.g., developers)'
                            value={this.state.groupName}
                            onChange={this.handleGroupNameInput}
                        />
                        <div style={styles.hint}>{'Use this as @' + (this.state.groupName || 'groupname')}</div>
                    </div>
                    <div className='col-xs-12 col-sm-3'>
                        <input
                            id={`displayName-${this.props.id}`}
                            className='form-control'
                            type='text'
                            placeholder='Display Name (e.g., Development Team)'
                            value={this.state.displayName}
                            onChange={this.handleDisplayNameInput}
                        />
                    </div>
                    <div className='col-xs-12 col-sm-5'>
                        <UsersInput
                            placeholder='@username1 @username2'
                            users={this.state.users}
                            onChange={this.handleUsersInput}
                        />
                    </div>
                    {deleteButton}
                </div>
                <div style={styles.errorLabel}>
                    {errorLabel}
                </div>
            </div>
        );
    }
}

const styles = {
    groupRow: {
        margin: '12px 0',
        borderBottom: '1px solid #ccc',
        padding: '4px 0 12px',
    },
    deleteIcon: {
        textDecoration: 'none',
        height: '20px',
        width: '24px',
        color: '#DB1C34',
        fontFamily: 'material',
        fontSize: '20px',
        lineHeight: '32px',
        margin: '0 0 0 -12px',
    },
    errorLabel: {
        margin: '8px 0 0',
        color: '#EB5757',
    },
    hint: {
        fontSize: '12px',
        color: 'rgba(0, 0, 0, 0.5)',
        marginTop: '4px',
    },
};
