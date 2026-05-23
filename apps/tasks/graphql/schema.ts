export const typeDefs = `#graphql
  enum TaskStatus {
    TODO
    IN_PROGRESS
    IN_REVIEW
    DONE
  }

  enum ProjectRole {
    OWNER
    MEMBER
  }

  type User {
    id:        ID!
    name:      String!
    email:     String!
    avatarUrl: String
  }

  type ProjectMember {
    user:    User!
    role:    ProjectRole!
  }

  type Comment {
    id:        ID!
    body:      String!
    author:    User!
    createdAt: String!
  }

  type Task {
    id:            ID!
    title:         String!
    description:   String
    status:        TaskStatus!
    assignee:      User
    createdAt:     String!
    updatedAt:     String!
    _commentCount: Int!
    comments:      [Comment!]!
  }

  type Project {
    id:        ID!
    name:      String!
    createdAt: String!
    members:   [ProjectMember!]!
    tasks:     [Task!]!
  }

  type Query {
    # My projects
    projects: [Project!]!

    # Single project with nested data
    project(id: ID!): Project

    # Tasks with optional status filter
    tasks(projectId: ID!, status: TaskStatus): [Task!]!

    # Single task with comments
    task(id: ID!): Task
  }

  type Mutation {
    updateTaskStatus(id: ID!, status: TaskStatus!): Task!
    assignTask(id: ID!, assigneeId: ID): Task!
  }
`
