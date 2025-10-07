import swaggerJsdoc from "swagger-jsdoc";

export const swaggerOptions: swaggerJsdoc.Options = {
  definition: {
    openapi: "3.0.0",
    info: {
      title: "Printrove API",
      version: "1.0.0",
      description: "API documentation for Printrove backend",
    },
    servers: [
      {
        url: "http://localhost:5001/api",
        description: "Local Dev Server",
      },
    ],
  },
  apis: [
    "./src/routes/*.ts",
    "./src/controllers/*.ts",
    "./src/routes/inventory/*.ts",
    "./src/routes/purchase/*.ts",
    "./src/dto/*.ts",
    "./src/models/*.ts",
    "./src/routes/merchantPanel.route.ts",
    "./src/controllers/merchantPanel.controller.ts",
  ], // adjust to your file structure
};

export const swaggerSpec = swaggerJsdoc(swaggerOptions);
