import swaggerJSDoc from "swagger-jsdoc";

const definition = {
  openapi: "3.0.3",
  info: {
    title: "Project FCAJ Backend API",
    version: "1.0.0",
    description: "Swagger documentation for the backend API.",
  },
  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
      },
    },
  },
  servers: [
    {
      url: "/",
      description: "Current server origin",
    },
  ],
};

const swaggerSpec = swaggerJSDoc({
  definition,
  apis: [],
});

swaggerSpec.paths = {
  "/livez": {
    get: {
      summary: "Liveness probe: the process can serve requests",
      tags: ["System"],
      responses: {
        200: {
          description: "Process is alive",
        },
      },
    },
  },
  "/readyz": {
    get: {
      summary: "Readiness probe: the instance can receive traffic",
      tags: ["System"],
      responses: {
        200: {
          description: "Startup finished and the server is not shutting down",
        },
        503: {
          description: "Still connecting to MongoDB, or draining for shutdown",
        },
      },
    },
  },
  "/health": {
    get: {
      summary: "Check backend and MongoDB status",
      tags: ["System"],
      responses: {
        200: {
          description: "Backend and MongoDB are connected",
        },
        503: {
          description: "Backend is running but MongoDB is unavailable",
        },
      },
    },
  },
  "/api/test": {
    get: {
      summary: "Test MongoDB read/write connectivity",
      tags: ["System"],
      responses: {
        200: {
          description: "MongoDB test document written and returned",
        },
        503: {
          description: "MongoDB connection failed",
        },
      },
    },
  },
  "/api/auth/register": {
    post: {
      summary: "Register a new user",
      tags: ["Auth"],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["firstName", "lastName", "email", "password"],
              properties: {
                firstName: {
                  type: "string",
                  example: "Thuong",
                },
                lastName: {
                  type: "string",
                  example: "Nguyen",
                },
                email: {
                  type: "string",
                  format: "email",
                  example: "thuong@example.com",
                },
                password: {
                  type: "string",
                  format: "password",
                  example: "secret123",
                },
                bio: {
                  type: "string",
                  example: "Trip organizer and finance lead.",
                },
                avatarUrl: {
                  type: "string",
                  example: "https://example.com/avatar.png",
                },
                defaultCurrency: {
                  type: "string",
                  example: "USD",
                },
                role: {
                  type: "string",
                  enum: ["admin", "user"],
                  example: "user",
                },
              },
              description:
                'Set `role` to `admin` or `user` when creating the account.',
            },
          },
        },
      },
      responses: {
        201: {
          description: "Account created successfully",
        },
        400: {
          description: "Invalid request payload",
        },
        409: {
          description: "Email already exists",
        },
        503: {
          description: "MongoDB connection failed",
        },
      },
    },
  },
  "/api/auth/login": {
    post: {
      summary: "Login a user",
      tags: ["Auth"],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["email", "password"],
              properties: {
                email: {
                  type: "string",
                  format: "email",
                  example: "thuong@example.com",
                },
                password: {
                  type: "string",
                  format: "password",
                  example: "secret123",
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: "Login successful",
        },
        400: {
          description: "Missing email or password",
        },
        401: {
          description: "Invalid credentials",
        },
        503: {
          description: "MongoDB connection failed",
        },
      },
    },
  },
  "/api/auth/forgot-password": {
    post: {
      summary: "Request a password reset OTP and reset link",
      tags: ["Auth"],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["email"],
              properties: {
                email: {
                  type: "string",
                  format: "email",
                  example: "thuong@example.com",
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description:
            "Password reset request accepted. The response does not reveal whether the email exists.",
        },
        400: {
          description: "Missing email",
        },
        503: {
          description: "MongoDB connection failed or email provider failed",
        },
      },
    },
  },
  "/api/auth/verify-reset-otp": {
    post: {
      summary: "Verify a password reset OTP before entering a new password",
      tags: ["Auth"],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["email", "otp"],
              properties: {
                email: {
                  type: "string",
                  format: "email",
                  example: "thuong@example.com",
                },
                otp: {
                  type: "string",
                  example: "123456",
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: "OTP verified successfully",
        },
        400: {
          description: "Missing, invalid, or expired OTP",
        },
        503: {
          description: "MongoDB connection failed",
        },
      },
    },
  },
  "/api/auth/reset-password": {
    post: {
      summary: "Reset a password with a reset token or OTP",
      tags: ["Auth"],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              oneOf: [
                {
                  type: "object",
                  required: ["token", "newPassword"],
                  properties: {
                    token: {
                      type: "string",
                      example: "5f3d4d...",
                    },
                    newPassword: {
                      type: "string",
                      format: "password",
                      example: "newsecret123",
                    },
                  },
                },
                {
                  type: "object",
                  required: ["email", "otp", "newPassword"],
                  properties: {
                    email: {
                      type: "string",
                      format: "email",
                      example: "thuong@example.com",
                    },
                    otp: {
                      type: "string",
                      example: "123456",
                    },
                    newPassword: {
                      type: "string",
                      format: "password",
                      example: "newsecret123",
                    },
                  },
                },
              ],
            },
          },
        },
      },
      responses: {
        200: {
          description: "Password reset successfully",
        },
        400: {
          description: "Missing, invalid, or expired reset credential",
        },
        503: {
          description: "MongoDB connection failed",
        },
      },
    },
  },
  "/api/users/me": {
    get: {
      summary: "Get the current logged-in user's profile",
      tags: ["Users"],
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: "User profile fetched successfully",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        404: {
          description: "User not found",
        },
        503: {
          description: "MongoDB connection failed",
        },
      },
    },
    patch: {
      summary: "Update the current logged-in user's profile",
      tags: ["Users"],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              properties: {
                firstName: {
                  type: "string",
                  example: "Thuong",
                },
                lastName: {
                  type: "string",
                  example: "Nguyen",
                },
                bio: {
                  type: "string",
                  example: "Trip organizer and finance lead.",
                },
                avatarUrl: {
                  type: "string",
                  example: "https://example.com/avatar.png",
                },
                defaultCurrency: {
                  type: "string",
                  enum: ["USD", "VND"],
                  example: "VND",
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: "User profile updated successfully",
        },
        400: {
          description: "Invalid update payload",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        404: {
          description: "User not found",
        },
        503: {
          description: "MongoDB connection failed",
        },
      },
    },
    delete: {
      summary: "Delete the current logged-in user's account",
      tags: ["Users"],
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: "Account deleted successfully",
        },
        400: {
          description: "Account cannot be deleted because linked data still exists or the final admin would be removed",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        404: {
          description: "User not found",
        },
        503: {
          description: "MongoDB connection failed",
        },
      },
    },
  },
  "/api/users/me/password": {
    patch: {
      summary: "Change the current logged-in user's password",
      tags: ["Users"],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["currentPassword", "newPassword"],
              properties: {
                currentPassword: {
                  type: "string",
                  format: "password",
                  example: "secret123",
                },
                newPassword: {
                  type: "string",
                  format: "password",
                  example: "newsecret123",
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: "Password updated successfully",
        },
        400: {
          description: "Missing or invalid password payload",
        },
        401: {
          description: "Missing or invalid bearer token, or current password is incorrect",
        },
        404: {
          description: "User not found",
        },
        503: {
          description: "MongoDB connection failed",
        },
      },
    },
  },
  "/api/users/me/billing": {
    get: {
      summary: "Get the current logged-in user's billing summary",
      tags: ["Billing"],
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: "Billing summary fetched successfully",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        404: {
          description: "User not found",
        },
        503: {
          description: "MongoDB connection failed",
        },
      },
    },
    patch: {
      summary: "Update the current logged-in user's billing plan",
      tags: ["Billing"],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["plan"],
              properties: {
                plan: {
                  type: "string",
                  enum: ["free", "pro"],
                  example: "pro",
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: "Billing plan updated successfully",
        },
        400: {
          description: "Missing or invalid billing plan payload",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        404: {
          description: "User not found",
        },
        503: {
          description: "MongoDB connection failed",
        },
      },
    },
  },
  "/api/users/me/billing/history": {
    get: {
      summary: "Get the current logged-in user's billing purchase history",
      tags: ["Billing"],
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: "Billing history fetched successfully",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        503: {
          description: "MongoDB connection failed",
        },
      },
    },
  },
  "/api/users/me/billing/auto-renew": {
    patch: {
      summary: "Toggle auto-renew for the current logged-in user's Pro plan",
      tags: ["Billing"],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["autoRenew"],
              properties: {
                autoRenew: {
                  type: "boolean",
                  example: true,
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: "Auto-renew updated successfully",
        },
        400: {
          description: "Missing or invalid auto-renew payload",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        404: {
          description: "User not found",
        },
        503: {
          description: "MongoDB connection failed",
        },
      },
    },
  },
  "/api/payments/vnpay/billing/create": {
    post: {
      summary: "Create a VNPay billing payment URL for upgrading to Pro",
      tags: ["Billing"],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["plan"],
              properties: {
                plan: {
                  type: "string",
                  enum: ["pro"],
                  example: "pro",
                },
                currency: {
                  type: "string",
                  enum: ["USD", "VND"],
                  example: "VND",
                },
                bankCode: {
                  type: "string",
                  example: "NCB",
                },
                locale: {
                  type: "string",
                  enum: ["vn", "en"],
                  example: "vn",
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: "VNPay payment URL created successfully",
        },
        400: {
          description: "Invalid billing payment payload",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        404: {
          description: "User not found",
        },
        409: {
          description: "Pro plan is already active",
        },
        503: {
          description: "MongoDB connection failed",
        },
      },
    },
  },
  "/api/payments/vnpay/return": {
    get: {
      summary: "VNPay return URL for billing payments",
      tags: ["Billing"],
      responses: {
        200: {
          description: "VNPay return processed successfully",
        },
        400: {
          description: "VNPay return verification failed",
        },
      },
    },
  },
  "/api/payments/vnpay/ipn": {
    get: {
      summary: "VNPay IPN callback for billing payments",
      tags: ["Billing"],
      responses: {
        200: {
          description: "VNPay IPN processed",
        },
      },
    },
  },
  "/api/users/me/payment-method": {
    get: {
      summary: "Get the current logged-in user's saved payment method",
      tags: ["Users"],
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: "Payment method fetched successfully",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        404: {
          description: "User not found",
        },
        503: {
          description: "MongoDB connection failed",
        },
      },
    },
    patch: {
      summary: "Save or update the current logged-in user's payment method",
      tags: ["Users"],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: [
                "cardholderName",
                "cardNumber",
                "expiryMonth",
                "expiryYear",
                "cvc",
              ],
              properties: {
                cardholderName: {
                  type: "string",
                  example: "Thuong Nguyen",
                },
                cardNumber: {
                  type: "string",
                  example: "4242 4242 4242 4242",
                },
                expiryMonth: {
                  type: "integer",
                  example: 12,
                },
                expiryYear: {
                  type: "integer",
                  example: 2030,
                },
                cvc: {
                  type: "string",
                  example: "123",
                },
                billingEmail: {
                  type: "string",
                  format: "email",
                  example: "thuong@example.com",
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: "Payment method saved successfully",
        },
        400: {
          description: "Missing or invalid payment method payload",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        404: {
          description: "User not found",
        },
        503: {
          description: "MongoDB connection failed",
        },
      },
    },
    delete: {
      summary: "Remove the current logged-in user's saved payment method",
      tags: ["Users"],
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: "Payment method removed successfully",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        404: {
          description: "User not found",
        },
        503: {
          description: "MongoDB connection failed",
        },
      },
    },
  },
  "/api/groups": {
    get: {
      summary: "Get groups for the current logged-in user",
      tags: ["Groups"],
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: "Groups fetched successfully",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        404: {
          description: "User not found",
        },
        503: {
          description: "MongoDB connection failed",
        },
      },
    },
    post: {
      summary: "Create a new group",
      tags: ["Groups"],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["name", "icon", "color"],
              properties: {
                name: {
                  type: "string",
                  example: "Summer Trip",
                },
                icon: {
                  type: "string",
                  example: "Plane",
                },
                color: {
                  type: "string",
                  example: "#16A34A",
                },
                members: {
                  type: "array",
                  items: {
                    type: "string",
                    format: "email",
                  },
                  example: ["alex@gmail.com", "mia@gmail.com"],
                },
              },
            },
          },
        },
      },
      responses: {
        201: {
          description: "Group created successfully",
        },
        400: {
          description: "Missing or invalid group payload",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        404: {
          description: "User not found",
        },
        503: {
          description: "MongoDB connection failed",
        },
      },
    },
  },
  "/api/groups/{groupId}": {
    get: {
      summary: "Get a single group for the current logged-in user",
      tags: ["Groups"],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          in: "path",
          name: "groupId",
          required: true,
          schema: {
            type: "string",
          },
        },
      ],
      responses: {
        200: {
          description: "Group fetched successfully",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        404: {
          description: "User or group not found",
        },
        503: {
          description: "MongoDB connection failed",
        },
      },
    },
    patch: {
      summary: "Update a group owned by the current logged-in user",
      tags: ["Groups"],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          in: "path",
          name: "groupId",
          required: true,
          schema: {
            type: "string",
          },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["name", "icon", "color"],
              properties: {
                name: {
                  type: "string",
                  example: "Summer Trip 2026",
                },
                icon: {
                  type: "string",
                  example: "🎉",
                },
                color: {
                  type: "string",
                  example: "#16A34A",
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: "Group updated successfully",
        },
        400: {
          description: "Missing or invalid group payload",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        404: {
          description: "User or group not found",
        },
        503: {
          description: "MongoDB connection failed",
        },
      },
    },
    delete: {
      summary: "Delete a group owned by the current logged-in user",
      tags: ["Groups"],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          in: "path",
          name: "groupId",
          required: true,
          schema: {
            type: "string",
          },
        },
      ],
      responses: {
        200: {
          description: "Group deleted successfully",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        404: {
          description: "User or group not found",
        },
        503: {
          description: "MongoDB connection failed",
        },
      },
    },
  },
  "/api/admin/groups/{groupId}/ban": {
    patch: {
      summary: "Ban or unban a group from the admin area",
      tags: ["Admin"],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          in: "path",
          name: "groupId",
          required: true,
          schema: { type: "string" },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["isBanned"],
              properties: {
                isBanned: { type: "boolean", example: true },
                reason: {
                  type: "string",
                  example: "Fraudulent activity detected.",
                },
              },
            },
          },
        },
      },
      responses: {
        200: { description: "Group ban status updated successfully" },
        400: { description: "Invalid request" },
        401: { description: "Missing or invalid bearer token" },
        403: { description: "Admin access required" },
        404: { description: "Group not found" },
        503: { description: "MongoDB or backend service failed" },
      },
    },
  },
  "/api/groups/{groupId}/members": {
    post: {
      summary: "Add a member to a group owned by the current logged-in user",
      tags: ["Groups"],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          in: "path",
          name: "groupId",
          required: true,
          schema: {
            type: "string",
          },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["email"],
              properties: {
                email: {
                  type: "string",
                  format: "email",
                  example: "alex@gmail.com",
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: "Member added successfully",
        },
        400: {
          description: "Missing or invalid member payload",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        404: {
          description: "User or group not found",
        },
      },
    },
  },
  "/api/groups/{groupId}/members/{memberId}": {
    delete: {
      summary: "Remove a member from a group owned by the current logged-in user",
      tags: ["Groups"],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          in: "path",
          name: "groupId",
          required: true,
          schema: {
            type: "string",
          },
        },
        {
          in: "path",
          name: "memberId",
          required: true,
          schema: {
            type: "string",
          },
        },
      ],
      responses: {
        200: {
          description: "Member removed successfully",
        },
        400: {
          description: "Invalid member removal request",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        404: {
          description: "User or group not found",
        },
      },
    },
  },
  "/api/expenses": {
    get: {
      summary: "Get expenses for the current logged-in user",
      tags: ["Expenses"],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          in: "query",
          name: "groupId",
          required: false,
          schema: {
            type: "string",
          },
        },
      ],
      responses: {
        200: {
          description: "Expenses fetched successfully",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        404: {
          description: "User or group not found",
        },
        503: {
          description: "MongoDB or backend service failed",
        },
      },
    },
    post: {
      summary: "Create an expense for the current logged-in user",
      tags: ["Expenses"],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["title", "category", "paidBy", "amount", "yourShare", "date"],
              properties: {
                title: {
                  type: "string",
                  example: "Team dinner",
                },
                category: {
                  type: "string",
                  example: "Food",
                },
                paidBy: {
                  type: "string",
                  example: "Jamie",
                },
                amount: {
                  type: "string",
                  example: "$120.00",
                },
                yourShare: {
                  type: "string",
                  example: "$30.00",
                },
                date: {
                  type: "string",
                  example: "Jun 22",
                },
                status: {
                  type: "string",
                  enum: ["Pending", "Settled"],
                  example: "Pending",
                },
                groupId: {
                  type: "string",
                  example: "6855abc1234567890def1234",
                },
                groupName: {
                  type: "string",
                  example: "Bali Trip 2026",
                },
                receiptId: {
                  type: "string",
                  example: "6855abc1234567890def5678",
                },
              },
            },
          },
        },
      },
      responses: {
        201: {
          description: "Expense created successfully",
        },
        400: {
          description: "Missing or invalid expense payload",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        404: {
          description: "User, group, or receipt not found",
        },
        503: {
          description: "MongoDB or backend service failed",
        },
      },
    },
  },
  "/api/expenses/{expenseId}": {
    patch: {
      summary: "Update an expense created by the current logged-in user",
      tags: ["Expenses"],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          in: "path",
          name: "expenseId",
          required: true,
          schema: {
            type: "string",
          },
          description: "MongoDB ObjectId of the expense to update",
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: [
                "paidByUserId",
                "title",
                "category",
                "amount",
                "splitMode",
                "participants",
              ],
              properties: {
                paidByUserId: {
                  type: "string",
                  example: "66b8f2e2b1a23c0012345678",
                },
                title: {
                  type: "string",
                  example: "Team dinner",
                },
                description: {
                  type: "string",
                  example: "Dinner after project kickoff.",
                },
                expenseDate: {
                  type: "string",
                  format: "date-time",
                  example: "2026-07-21T00:00:00.000Z",
                },
                category: {
                  type: "string",
                  example: "food",
                },
                amount: {
                  type: "number",
                  example: 120,
                },
                splitMode: {
                  type: "string",
                  enum: ["equal", "custom"],
                  example: "equal",
                },
                participants: {
                  type: "array",
                  items: {
                    type: "object",
                    required: ["userId", "shareAmount"],
                    properties: {
                      userId: {
                        type: "string",
                        example: "66b8f2e2b1a23c0012345679",
                      },
                      shareAmount: {
                        type: "number",
                        example: 60,
                      },
                    },
                  },
                },
                receiptId: {
                  type: "string",
                  nullable: true,
                  example: "66b8f2e2b1a23c0012345680",
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: "Expense updated successfully",
        },
        400: {
          description: "Missing or invalid expense payload",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        403: {
          description: "Only the expense creator can update it",
        },
        404: {
          description: "User, group, receipt, or expense not found",
        },
        409: {
          description:
            "Conflict \u2013 one or more payments have been marked as sent and the update would affect them",
        },
        503: {
          description: "MongoDB or backend service failed",
        },
      },
    },
    delete: {
      summary: "Delete an expense created by the current logged-in user",
      tags: ["Expenses"],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          in: "path",
          name: "expenseId",
          required: true,
          schema: {
            type: "string",
          },
          description: "MongoDB ObjectId of the expense to delete",
        },
      ],
      responses: {
        200: {
          description: "Expense deleted successfully",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        403: {
          description: "Only the expense creator can delete it",
        },
        404: {
          description: "User or expense not found",
        },
        409: {
          description:
            "Conflict \u2013 expense has been settled or has payments marked as sent",
        },
        503: {
          description: "MongoDB or backend service failed",
        },
      },
    },
    get: {
      summary: "Get a single expense visible to the current logged-in user",
      tags: ["Expenses"],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          in: "path",
          name: "expenseId",
          required: true,
          schema: {
            type: "string",
          },
          description: "MongoDB ObjectId of the expense",
        },
      ],
      responses: {
        200: {
          description: "Expense fetched successfully",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        404: {
          description: "User or expense not found",
        },
        503: {
          description: "MongoDB or backend service failed",
        },
      },
    },
  },
  "/api/expenses/{expenseId}/settlement": {
    patch: {
      summary: "Mark an expense as settled",
      description:
        "Only the user identified by paidByUserId (the creditor) can mark the expense as settled. " +
        "All child settlements must already be in 'sent' status (each debtor must have called Mark as sent first). " +
        "Group owners, admins, and debtors are not permitted regardless of their role.",
      tags: ["Expenses"],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          in: "path",
          name: "expenseId",
          required: true,
          schema: {
            type: "string",
          },
          description: "MongoDB ObjectId of the expense to settle",
        },
      ],
      requestBody: {
        required: false,
        content: {
          "application/json": {
            schema: {
              type: "object",
              properties: {
                settlementNote: {
                  type: "string",
                  nullable: true,
                  example: "Paid via bank transfer",
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: "Expense marked as settled successfully",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        403: {
          description:
            "Forbidden – the current user is not the paidByUserId (creditor) of this expense. Group owners, admins, and debtors receive this error.",
        },
        404: {
          description: "User or expense not found",
        },
        409: {
          description:
            "Conflict – expense is already settled, or one or more payments have not been marked as sent by the debtor yet.",
        },
        503: {
          description: "MongoDB or backend service failed",
        },
      },
    },
  },
  "/api/receipts/presign": {
    post: {
      summary: "Create a presigned S3 upload URL for a receipt file",
      tags: ["Receipts"],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["originalFileName", "mimeType", "sizeInBytes"],
              properties: {
                originalFileName: {
                  type: "string",
                  example: "team-dinner-receipt.pdf",
                },
                mimeType: {
                  type: "string",
                  enum: ["image/jpeg", "image/png", "application/pdf"],
                  example: "application/pdf",
                },
                sizeInBytes: {
                  type: "integer",
                  example: 248120,
                },
                groupId: {
                  type: "string",
                  example: "6855abc1234567890def1234",
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: "Presigned upload URL created successfully",
        },
        400: {
          description: "Missing or invalid receipt upload payload",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        404: {
          description: "User or group not found",
        },
        503: {
          description: "S3 configuration or backend service failed",
        },
      },
    },
  },
  "/api/receipts": {
    get: {
      summary: "Get receipt uploads for the current logged-in user",
      tags: ["Receipts"],
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: "Receipts fetched successfully",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        404: {
          description: "User not found",
        },
        503: {
          description: "MongoDB or backend service failed",
        },
      },
    },
    post: {
      summary: "Store a receipt upload record after successful S3 upload",
      tags: ["Receipts"],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: [
                "originalFileName",
                "storedFileName",
                "storagePath",
                "mimeType",
                "sizeInBytes",
              ],
              properties: {
                originalFileName: {
                  type: "string",
                  example: "team-dinner-receipt.pdf",
                },
                storedFileName: {
                  type: "string",
                  example: "1718950000-acde1234-team-dinner-receipt.pdf",
                },
                storagePath: {
                  type: "string",
                  example:
                    "receipts/6855abc1234567890def1234/2026/06/1718950000-acde1234-team-dinner-receipt.pdf",
                },
                mimeType: {
                  type: "string",
                  enum: ["image/jpeg", "image/png", "application/pdf"],
                  example: "application/pdf",
                },
                sizeInBytes: {
                  type: "integer",
                  example: 248120,
                },
                groupId: {
                  type: "string",
                  example: "6855abc1234567890def1234",
                },
              },
            },
          },
        },
      },
      responses: {
        201: {
          description: "Receipt record stored successfully",
        },
        400: {
          description: "Missing or invalid receipt record payload",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        404: {
          description: "User or group not found",
        },
        503: {
          description: "MongoDB, S3 configuration, or backend service failed",
        },
      },
    },
  },
  "/api/receipts/{receiptId}": {
    get: {
      summary: "Get a single receipt upload for the current logged-in user",
      tags: ["Receipts"],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          in: "path",
          name: "receiptId",
          required: true,
          schema: {
            type: "string",
          },
        },
      ],
      responses: {
        200: {
          description: "Receipt fetched successfully",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        404: {
          description: "User or receipt not found",
        },
        503: {
          description: "MongoDB or backend service failed",
        },
      },
    },
  },
  "/api/receipts/{receiptId}/view-url": {
    get: {
      summary: "Create a presigned S3 URL to view or download a receipt file",
      tags: ["Receipts"],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          in: "path",
          name: "receiptId",
          required: true,
          schema: {
            type: "string",
          },
        },
        {
          in: "query",
          name: "download",
          required: false,
          schema: {
            type: "boolean",
          },
          description: "Set true to force attachment download instead of inline view.",
        },
      ],
      responses: {
        200: {
          description: "Presigned receipt access URL created successfully",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        404: {
          description: "User or receipt not found",
        },
        503: {
          description: "S3 configuration, MongoDB, or backend service failed",
        },
      },
    },
  },
  "/api/admin/users": {
    get: {
      summary: "Get all users for admin management",
      tags: ["Admin"],
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: "Admin users fetched successfully",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        403: {
          description: "Admin access required",
        },
        503: {
          description: "MongoDB or backend service failed",
        },
      },
    },
  },
  "/api/admin/users/export": {
    get: {
      summary: "Export all admin user records as CSV",
      tags: ["Admin"],
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: "CSV export generated successfully",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        403: {
          description: "Admin access required",
        },
        503: {
          description: "MongoDB or backend service failed",
        },
      },
    },
  },
  "/api/admin/users/{userId}": {
    get: {
      summary: "Get admin detail for a specific user",
      tags: ["Admin"],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          in: "path",
          name: "userId",
          required: true,
          schema: {
            type: "string",
          },
        },
      ],
      responses: {
        200: {
          description: "Admin user fetched successfully",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        403: {
          description: "Admin access required",
        },
        404: {
          description: "User not found",
        },
        503: {
          description: "MongoDB or backend service failed",
        },
      },
    },
    patch: {
      summary: "Update a user's role from the admin area",
      tags: ["Admin"],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          in: "path",
          name: "userId",
          required: true,
          schema: {
            type: "string",
          },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["role"],
              properties: {
                role: {
                  type: "string",
                  enum: ["admin", "user"],
                  example: "admin",
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: "User role updated successfully",
        },
        400: {
          description: "Invalid role or protected self-update attempt",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        403: {
          description: "Admin access required",
        },
        404: {
          description: "User not found",
        },
        503: {
          description: "MongoDB or backend service failed",
        },
      },
    },
    delete: {
      summary: "Delete a user from the admin area when no linked data remains",
      tags: ["Admin"],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          in: "path",
          name: "userId",
          required: true,
          schema: {
            type: "string",
          },
        },
      ],
      responses: {
        200: {
          description: "User deleted successfully",
        },
        400: {
          description: "Protected user or linked data still exists",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        403: {
          description: "Admin access required",
        },
        404: {
          description: "User not found",
        },
        503: {
          description: "MongoDB or backend service failed",
        },
      },
    },
  },
  "/api/admin/users/{userId}/ban": {
    patch: {
      summary: "Ban or unban a user from the admin area",
      tags: ["Admin"],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          in: "path",
          name: "userId",
          required: true,
          schema: { type: "string" },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["isBanned"],
              properties: {
                isBanned: { type: "boolean", example: true },
                reason: {
                  type: "string",
                  example: "Repeated abusive behavior.",
                },
              },
            },
          },
        },
      },
      responses: {
        200: { description: "User ban status updated successfully" },
        400: { description: "Invalid request or protected admin action" },
        401: { description: "Missing or invalid bearer token" },
        403: { description: "Admin access required" },
        404: { description: "User not found" },
        503: { description: "MongoDB or backend service failed" },
      },
    },
  },
  "/api/notifications/preferences": {
    get: {
      summary: "Get current user notification preferences",
      tags: ["Notifications"],
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: "Notification preferences fetched successfully",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  ok: { type: "boolean", example: true },
                  message: { type: "string" },
                  notificationPreferences: {
                    type: "object",
                    properties: {
                      expenseAdded: { type: "boolean", example: true },
                      paymentReceived: { type: "boolean", example: true },
                      settlementReminders: { type: "boolean", example: true },
                      groupInvites: { type: "boolean", example: true },
                      productUpdatesAndTips: { type: "boolean", example: false },
                    },
                  },
                },
              },
            },
          },
        },
        401: { description: "Missing or invalid bearer token" },
        404: { description: "User not found" },
        503: { description: "MongoDB or backend service failed" },
      },
    },
    patch: {
      summary: "Update current user notification preferences (partial update)",
      tags: ["Notifications"],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["notificationPreferences"],
              properties: {
                notificationPreferences: {
                  type: "object",
                  description:
                    "Partial update – only include the fields you want to change. Unknown fields are rejected.",
                  properties: {
                    expenseAdded: { type: "boolean" },
                    paymentReceived: { type: "boolean" },
                    settlementReminders: { type: "boolean" },
                    groupInvites: { type: "boolean" },
                    productUpdatesAndTips: { type: "boolean" },
                  },
                  example: {
                    expenseAdded: true,
                    productUpdatesAndTips: false,
                  },
                },
              },
            },
          },
        },
      },
      responses: {
        200: { description: "Notification preferences updated successfully" },
        400: {
          description:
            "Empty body, unknown field, or non-boolean value provided",
        },
        401: { description: "Missing or invalid bearer token" },
        404: { description: "User not found" },
        503: { description: "MongoDB or backend service failed" },
      },
    },
  },
  "/api/notifications": {
    get: {
      summary: "List in-app notifications for the current user",
      tags: ["Notifications"],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          in: "query",
          name: "page",
          schema: { type: "integer", default: 1 },
          description: "Page number (1-indexed)",
        },
        {
          in: "query",
          name: "limit",
          schema: { type: "integer", default: 20, maximum: 100 },
          description: "Number of notifications per page",
        },
      ],
      responses: {
        200: {
          description: "Notifications fetched successfully",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  ok: { type: "boolean", example: true },
                  message: { type: "string" },
                  notifications: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        id: { type: "string" },
                        recipientUserId: { type: "string" },
                        actorUserId: { type: "string", nullable: true },
                        type: {
                          type: "string",
                          enum: [
                            "expense_added",
                            "payment_received",
                            "settlement_reminder",
                            "group_invite",
                            "product_update",
                            "settlement_dispute_created",
                          ],
                        },
                        title: { type: "string" },
                        message: { type: "string" },
                        groupId: { type: "string", nullable: true },
                        expenseId: { type: "string", nullable: true },
                        settlementId: { type: "string", nullable: true },
                        disputeId: { type: "string", nullable: true },
                        isRead: { type: "boolean" },
                        readAt: { type: "string", format: "date-time", nullable: true },
                        deduplicationKey: { type: "string", nullable: true },
                        createdAt: { type: "string", format: "date-time" },
                      },
                    },
                  },
                  pagination: {
                    type: "object",
                    properties: {
                      page: { type: "integer" },
                      limit: { type: "integer" },
                      total: { type: "integer" },
                      totalPages: { type: "integer" },
                    },
                  },
                },
              },
            },
          },
        },
        400: { description: "Invalid page or limit parameter" },
        401: { description: "Missing or invalid bearer token" },
        503: { description: "MongoDB or backend service failed" },
      },
    },
  },
  "/api/notifications/unread-count": {
    get: {
      summary: "Get unread notification count for the current user",
      tags: ["Notifications"],
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: "Unread count fetched successfully",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  ok: { type: "boolean", example: true },
                  message: { type: "string" },
                  unreadCount: { type: "integer", example: 3 },
                },
              },
            },
          },
        },
        401: { description: "Missing or invalid bearer token" },
        503: { description: "MongoDB or backend service failed" },
      },
    },
  },
  "/api/notifications/read-all": {
    patch: {
      summary: "Mark all notifications as read for the current user",
      tags: ["Notifications"],
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: "All notifications marked as read",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  ok: { type: "boolean", example: true },
                  message: { type: "string" },
                  modifiedCount: { type: "integer", example: 5 },
                },
              },
            },
          },
        },
        401: { description: "Missing or invalid bearer token" },
        503: { description: "MongoDB or backend service failed" },
      },
    },
  },
  "/api/notifications/{notificationId}/read": {
    patch: {
      summary: "Mark a single notification as read",
      tags: ["Notifications"],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          in: "path",
          name: "notificationId",
          required: true,
          schema: { type: "string" },
          description: "MongoDB ObjectId of the notification",
        },
      ],
      responses: {
        200: { description: "Notification marked as read" },
        401: { description: "Missing or invalid bearer token" },
        404: {
          description:
            "Notification not found (or belongs to another user – treated as not found)",
        },
        503: { description: "MongoDB or backend service failed" },
      },
    },
  },
  "/api/notifications/{notificationId}": {
    delete: {
      summary: "Delete a notification",
      tags: ["Notifications"],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          in: "path",
          name: "notificationId",
          required: true,
          schema: { type: "string" },
          description: "MongoDB ObjectId of the notification",
        },
      ],
      responses: {
        200: { description: "Notification deleted successfully" },
        401: { description: "Missing or invalid bearer token" },
        404: {
          description:
            "Notification not found (or belongs to another user – treated as not found)",
        },
        503: { description: "MongoDB or backend service failed" },
      },
    },
  },
  "/api/settlements/my": {
    get: {
      summary: "Get settlements for the current user (as debtor or creditor)",
      description:
        "Returns settlements where the current user is either the debtor or the creditor. Supports pagination and filtering by status, groupId, expenseId, and role.",
      tags: ["Settlements"],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          in: "query",
          name: "page",
          schema: { type: "integer", minimum: 1, default: 1 },
          description: "Page number (default 1)",
        },
        {
          in: "query",
          name: "limit",
          schema: { type: "integer", minimum: 1, maximum: 100, default: 20 },
          description: "Items per page (default 20, max 100)",
        },
        {
          in: "query",
          name: "status",
          schema: { type: "string", enum: ["pending", "sent"] },
          description: "Filter by settlement status",
        },
        {
          in: "query",
          name: "groupId",
          schema: { type: "string" },
          description: "Filter by group (MongoDB ObjectId)",
        },
        {
          in: "query",
          name: "expenseId",
          schema: { type: "string" },
          description: "Filter by expense (MongoDB ObjectId)",
        },
        {
          in: "query",
          name: "role",
          schema: { type: "string", enum: ["debtor", "creditor"] },
          description: "Filter by user role in the settlement",
        },
      ],
      responses: {
        200: {
          description: "Settlements fetched successfully with pagination metadata",
        },
        400: {
          description: "Invalid query parameters (page, limit, status, groupId, expenseId, or role)",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        503: {
          description: "MongoDB or backend service failed",
        },
      },
    },
  },
  "/api/settlements/{settlementId}/sent": {
    patch: {
      summary: "Mark a settlement as sent (debtor payment sent)",
      description:
        "Only the debtor of the settlement can call this endpoint. Transitions the settlement from pending to sent. Idempotent: if already sent, returns the current state without changes. Creates a payment_received notification for the creditor if their paymentReceived preference is enabled. The notification content should be treated as a payment sent confirmation, not a receipt acknowledgement.",
      tags: ["Settlements"],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          in: "path",
          name: "settlementId",
          required: true,
          schema: { type: "string" },
          description: "MongoDB ObjectId of the settlement",
        },
      ],
      responses: {
        200: {
          description: "Settlement marked as sent successfully (or already sent \u2013 idempotent)",
        },
        400: {
          description: "settlementId is not a valid ObjectId",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        404: {
          description: "Settlement not found or does not belong to the current user as debtor",
        },
        503: {
          description: "MongoDB or backend service failed",
        },
      },
    },
  },
  "/api/notifications/sync": {
    post: {
      summary: "Sync settlement reminders for the current user",
      tags: ["Notifications"],
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: "Sync completed",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  ok: { type: "boolean" },
                  message: { type: "string" },
                  created: { type: "boolean" },
                  pendingSettlementCount: { type: "integer" }
                }
              }
            }
          }
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        503: {
          description: "Database failure",
        },
      },
    },
  },
  "/api/admin/notifications/product-update": {
    post: {
      summary: "Broadcast a product update notification (Admin only)",
      tags: ["Admin", "Notifications"],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["title", "message"],
              properties: {
                title: {
                  type: "string",
                  maxLength: 120,
                  example: "New Splitly feature",
                },
                message: {
                  type: "string",
                  maxLength: 1000,
                  example: "You can now upload receipts directly from your phone.",
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: "Product update notifications sent successfully",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  ok: { type: "boolean" },
                  message: { type: "string" },
                  recipientCount: { type: "integer" },
                  createdCount: { type: "integer" }
                }
              }
            }
          }
        },
        400: {
          description: "Invalid request body (e.g. title/message missing or too long)",
        },
        401: {
          description: "Missing or invalid bearer token",
        },
        403: {
          description: "User is not an admin",
        },
        503: {
          description: "Database failure",
        },
      },
    },
  },

  // ─── Settlement Disputes — User APIs ───────────────────────────────────────

  "/api/settlement-disputes/evidence/presign": {
    post: {
      summary: "Create presigned URL for evidence upload (Pro only)",
      description: "Requires an active Pro subscription. Returns a presigned S3 PUT URL. The client must upload the file directly to S3 before calling POST /api/settlement-disputes.",
      tags: ["Settlement Disputes"],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["settlementId", "originalFileName", "mimeType", "sizeInBytes"],
              properties: {
                settlementId: { type: "string", example: "64a1f2b3c4d5e6f7a8b9c0d1" },
                originalFileName: { type: "string", example: "bank-transfer.jpg" },
                mimeType: {
                  type: "string",
                  enum: ["image/jpeg", "image/png", "image/webp"],
                  example: "image/jpeg",
                },
                sizeInBytes: { type: "integer", example: 245000 },
              },
            },
          },
        },
      },
      responses: {
        201: {
          description: "Presigned upload URL created successfully",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  ok: { type: "boolean" },
                  message: { type: "string" },
                  uploadUrl: { type: "string" },
                  objectKey: { type: "string" },
                  expiresIn: { type: "integer" },
                  headers: {
                    type: "object",
                    properties: {
                      "Content-Type": { type: "string" },
                    },
                  },
                },
              },
            },
          },
        },
        400: { description: "Validation error (invalid file type, size exceeds limit, etc.)" },
        401: { description: "Missing or invalid bearer token" },
        403: { description: "User does not have an active Pro subscription" },
        404: { description: "Settlement not found or user is not debtor/creditor" },
        409: { description: "Settlement status is not eligible for dispute, or user has already disputed this settlement" },
        503: { description: "Database or S3 failure" },
      },
    },
  },

  "/api/settlement-disputes": {
    post: {
      summary: "Create a settlement dispute (Pro only)",
      description: "Creates a dispute for a settlement with pending, sent, or done status. User must have an active Pro subscription. Evidence must be uploaded to S3 first via the presign endpoint.",
      tags: ["Settlement Disputes"],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["settlementId", "reason", "description"],
              properties: {
                settlementId: { type: "string", example: "64a1f2b3c4d5e6f7a8b9c0d1" },
                reason: {
                  type: "string",
                  enum: [
                    "payment_not_received",
                    "incorrect_amount",
                    "unauthorized_settlement",
                    "other",
                  ],
                  example: "payment_not_received",
                },
                description: {
                  type: "string",
                  minLength: 10,
                  maxLength: 1000,
                  example: "The settlement was marked as sent but I have not received the payment.",
                },
                evidence: {
                  type: "array",
                  maxItems: 3,
                  items: {
                    type: "object",
                    required: ["objectKey", "originalFileName", "mimeType", "sizeInBytes"],
                    properties: {
                      objectKey: { type: "string" },
                      originalFileName: { type: "string", example: "bank-transfer.jpg" },
                      mimeType: {
                        type: "string",
                        enum: ["image/jpeg", "image/png", "image/webp"],
                      },
                      sizeInBytes: { type: "integer", example: 245000 },
                    },
                  },
                },
              },
            },
          },
        },
      },
      responses: {
        201: {
          description: "Settlement dispute created successfully",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  ok: { type: "boolean" },
                  message: { type: "string" },
                  dispute: { type: "object" },
                },
              },
            },
          },
        },
        400: { description: "Validation error" },
        401: { description: "Missing or invalid bearer token" },
        403: { description: "User does not have an active Pro subscription" },
        404: { description: "Settlement not found or user is not debtor/creditor" },
        409: { description: "Duplicate dispute or settlement status is not eligible for dispute" },
        503: { description: "Database or S3 failure" },
      },
    },
  },

  "/api/settlement-disputes/my": {
    get: {
      summary: "List current user's settlement disputes",
      description: "Returns disputes created by the authenticated user. Viewing does not require Pro.",
      tags: ["Settlement Disputes"],
      security: [{ bearerAuth: [] }],
      parameters: [
        { in: "query", name: "page", schema: { type: "integer", default: 1 } },
        { in: "query", name: "limit", schema: { type: "integer", default: 20, maximum: 100 } },
        {
          in: "query",
          name: "status",
          schema: { type: "string", enum: ["pending", "resolved", "rejected"] },
        },
        { in: "query", name: "settlementId", schema: { type: "string" } },
        { in: "query", name: "groupId", schema: { type: "string" } },
      ],
      responses: {
        200: {
          description: "List of disputes fetched successfully",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  ok: { type: "boolean" },
                  message: { type: "string" },
                  disputes: { type: "array", items: { type: "object" } },
                  pagination: {
                    type: "object",
                    properties: {
                      page: { type: "integer" },
                      limit: { type: "integer" },
                      total: { type: "integer" },
                      totalPages: { type: "integer" },
                    },
                  },
                },
              },
            },
          },
        },
        400: { description: "Invalid query parameter" },
        401: { description: "Missing or invalid bearer token" },
        503: { description: "Database failure" },
      },
    },
  },

  "/api/settlement-disputes/{disputeId}": {
    get: {
      summary: "Get a settlement dispute by ID (creator only)",
      description: "Returns the full dispute detail. Only the user who created the dispute can access it. Viewing does not require Pro.",
      tags: ["Settlement Disputes"],
      security: [{ bearerAuth: [] }],
      parameters: [
        { in: "path", name: "disputeId", required: true, schema: { type: "string" } },
      ],
      responses: {
        200: {
          description: "Dispute fetched successfully",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  ok: { type: "boolean" },
                  message: { type: "string" },
                  dispute: { type: "object" },
                },
              },
            },
          },
        },
        401: { description: "Missing or invalid bearer token" },
        404: { description: "Dispute not found or user is not the creator" },
        503: { description: "Database failure" },
      },
    },
  },

  "/api/settlement-disputes/{disputeId}/evidence/{evidenceId}/view-url": {
    get: {
      summary: "Get presigned view URL for dispute evidence (creator only)",
      description: "Returns a temporary presigned GET URL for the evidence file. Only the creator can access. Viewing does not require Pro.",
      tags: ["Settlement Disputes"],
      security: [{ bearerAuth: [] }],
      parameters: [
        { in: "path", name: "disputeId", required: true, schema: { type: "string" } },
        { in: "path", name: "evidenceId", required: true, schema: { type: "string" } },
      ],
      responses: {
        200: {
          description: "Evidence view URL created successfully",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  ok: { type: "boolean" },
                  message: { type: "string" },
                  url: { type: "string" },
                  expiresIn: { type: "integer" },
                },
              },
            },
          },
        },
        401: { description: "Missing or invalid bearer token" },
        404: { description: "Dispute or evidence not found" },
        503: { description: "S3 failure" },
      },
    },
  },

  // ─── Settlement Disputes — Admin APIs ─────────────────────────────────────

  "/api/admin/settlement-disputes": {
    get: {
      summary: "Admin: list all settlement disputes",
      tags: ["Admin — Settlement Disputes"],
      security: [{ bearerAuth: [] }],
      parameters: [
        { in: "query", name: "page", schema: { type: "integer", default: 1 } },
        { in: "query", name: "limit", schema: { type: "integer", default: 20, maximum: 100 } },
        {
          in: "query",
          name: "status",
          schema: { type: "string", enum: ["pending", "resolved", "rejected"] },
        },
        { in: "query", name: "settlementId", schema: { type: "string" } },
        { in: "query", name: "groupId", schema: { type: "string" } },
        { in: "query", name: "createdByUserId", schema: { type: "string" } },
      ],
      responses: {
        200: {
          description: "Disputes fetched successfully",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  ok: { type: "boolean" },
                  message: { type: "string" },
                  disputes: { type: "array", items: { type: "object" } },
                  pagination: {
                    type: "object",
                    properties: {
                      page: { type: "integer" },
                      limit: { type: "integer" },
                      total: { type: "integer" },
                      totalPages: { type: "integer" },
                    },
                  },
                },
              },
            },
          },
        },
        400: { description: "Invalid query parameter" },
        401: { description: "Missing or invalid bearer token" },
        403: { description: "User is not an admin" },
        503: { description: "Database failure" },
      },
    },
  },

  "/api/admin/settlement-disputes/{disputeId}": {
    get: {
      summary: "Admin: get settlement dispute by ID",
      tags: ["Admin — Settlement Disputes"],
      security: [{ bearerAuth: [] }],
      parameters: [
        { in: "path", name: "disputeId", required: true, schema: { type: "string" } },
      ],
      responses: {
        200: {
          description: "Dispute fetched successfully",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  ok: { type: "boolean" },
                  message: { type: "string" },
                  dispute: { type: "object" },
                },
              },
            },
          },
        },
        401: { description: "Missing or invalid bearer token" },
        403: { description: "User is not an admin" },
        404: { description: "Dispute not found" },
        503: { description: "Database failure" },
      },
    },
  },

  "/api/admin/settlement-disputes/{disputeId}/status": {
    patch: {
      summary: "Admin: update settlement dispute status",
      description: "Allowed transitions: pending → resolved, pending → rejected. adminNote is required.",
      tags: ["Admin — Settlement Disputes"],
      security: [{ bearerAuth: [] }],
      parameters: [
        { in: "path", name: "disputeId", required: true, schema: { type: "string" } },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["status", "adminNote"],
              properties: {
                status: {
                  type: "string",
                  enum: ["resolved", "rejected"],
                  example: "resolved",
                },
                adminNote: {
                  type: "string",
                  maxLength: 1000,
                  example: "The complaint was verified and handled by the administrator.",
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: "Dispute status updated successfully",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  ok: { type: "boolean" },
                  message: { type: "string" },
                  dispute: { type: "object" },
                },
              },
            },
          },
        },
        400: { description: "Validation error (missing status, adminNote, or invalid target status)" },
        401: { description: "Missing or invalid bearer token" },
        403: { description: "User is not an admin" },
        404: { description: "Dispute not found" },
        409: { description: "Invalid status transition (e.g. dispute is already resolved or rejected)" },
        503: { description: "Database failure" },
      },
    },
  },

  "/api/admin/settlement-disputes/{disputeId}/evidence/{evidenceId}/view-url": {
    get: {
      summary: "Admin: get presigned view URL for dispute evidence",
      tags: ["Admin — Settlement Disputes"],
      security: [{ bearerAuth: [] }],
      parameters: [
        { in: "path", name: "disputeId", required: true, schema: { type: "string" } },
        { in: "path", name: "evidenceId", required: true, schema: { type: "string" } },
      ],
      responses: {
        200: {
          description: "Evidence view URL created successfully",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  ok: { type: "boolean" },
                  message: { type: "string" },
                  url: { type: "string" },
                  expiresIn: { type: "integer" },
                },
              },
            },
          },
        },
        401: { description: "Missing or invalid bearer token" },
        403: { description: "User is not an admin" },
        404: { description: "Dispute or evidence not found" },
        503: { description: "S3 failure" },
      },
    },
  },
};

export default swaggerSpec;

