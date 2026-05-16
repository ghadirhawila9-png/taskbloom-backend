const bcrypt = require("bcryptjs");
const express = require("express");
const cors = require("cors");
require("dotenv").config();
const db = require("./db");

const app = express();

app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 5000;

app.get("/", (req, res) => {
  res.send("TaskBloom Backend is running ✅");
});

app.get("/test-db", (req, res) => {
  db.query("SELECT 1 AS test", (err) => {
    if (err) {
      console.log(err);
      return res.status(500).send("Database connection failed ❌");
    }

    res.send("Database connected successfully ✅");
  });
});

app.get("/create-tables", (req, res) => {
  const usersTable = `
    CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      email VARCHAR(100) NOT NULL UNIQUE,
      password VARCHAR(255) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `;

  const tasksTable = `
    CREATE TABLE IF NOT EXISTS tasks (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT,
      title VARCHAR(255) NOT NULL,
      description TEXT,
      category VARCHAR(50),
      priority VARCHAR(50),
      due_date DATETIME,
      status VARCHAR(50) DEFAULT 'Pending',
      repeat_type VARCHAR(50) DEFAULT 'None',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `;

  db.query(usersTable, (err) => {
    if (err) {
      console.log(err);
      return res.status(500).send("Users table creation failed ❌");
    }

    db.query(tasksTable, (err) => {
      if (err) {
        console.log(err);
        return res.status(500).send("Tasks table creation failed ❌");
      }

      res.send("Users and Tasks tables created successfully ✅");
    });
  });
});

app.post("/register", async (req, res) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    return res.status(400).json({
      message: "All fields are required",
    });
  }

  try {
    const hashedPassword = await bcrypt.hash(password, 10);

    const sql = "INSERT INTO users (name, email, password) VALUES (?, ?, ?)";

    db.query(sql, [name, email, hashedPassword], (err, result) => {
      if (err) {
        console.log(err);

        if (err.code === "ER_DUP_ENTRY") {
          return res.status(400).json({
            message: "Email already exists",
          });
        }

        return res.status(500).json({
          message: "Registration failed",
        });
      }

      res.status(201).json({
        message: "User registered successfully",
        userId: result.insertId,
      });
    });
  } catch (error) {
    res.status(500).json({
      message: "Server error",
    });
  }
});

app.post("/login", (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({
      message: "Email and password are required",
    });
  }

  const sql = "SELECT * FROM users WHERE email = ?";

  db.query(sql, [email], async (err, result) => {
    if (err) {
      console.log(err);

      return res.status(500).json({
        message: "Login failed",
      });
    }

    if (result.length === 0) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    const user = result[0];

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return res.status(401).json({
        message: "Invalid password",
      });
    }

    res.status(200).json({
      message: "Login successful ✅",
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
    });
  });
});

app.post("/add-task", (req, res) => {
  const {
    user_id,
    title,
    description,
    category,
    priority,
    due_date,
    repeat_type,
  } = req.body;

  if (!user_id || !title || !due_date) {
    return res.status(400).json({
      message: "Required fields are missing",
    });
  }

  const formattedDueDate = due_date ? due_date.replace("T", " ") : null;

  const sql = `
    INSERT INTO tasks 
    (user_id, title, description, category, priority, due_date, repeat_type)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `;

  db.query(
    sql,
    [
      user_id,
      title,
      description,
      category,
      priority,
      formattedDueDate,
      repeat_type || "None",
    ],
    (err, result) => {
      if (err) {
        console.log(err);

        return res.status(500).json({
          message: "Task creation failed",
        });
      }

      res.status(201).json({
        message: "Task added successfully ✅",
        taskId: result.insertId,
      });
    }
  );
});

app.get("/tasks/:userId", (req, res) => {
  const { userId } = req.params;

  const sql = `
    SELECT *
    FROM tasks
    WHERE user_id = ?
    ORDER BY created_at DESC
  `;

  db.query(sql, [userId], (err, result) => {
    if (err) {
      console.log(err);

      return res.status(500).json({
        message: "Failed to fetch tasks",
      });
    }

    res.status(200).json(result);
  });
});

app.put("/update-task/:id", (req, res) => {
  const { id } = req.params;

  const {
    title,
    description,
    category,
    priority,
    due_date,
    status,
    repeat_type,
  } = req.body;

  const formattedDueDate = due_date ? due_date.replace("T", " ") : null;

  const sql = `
    UPDATE tasks
    SET
      title = ?,
      description = ?,
      category = ?,
      priority = ?,
      due_date = ?,
      status = ?,
      repeat_type = ?
    WHERE id = ?
  `;

  db.query(
    sql,
    [
      title,
      description,
      category,
      priority,
      formattedDueDate,
      status,
      repeat_type || "None",
      id,
    ],
    (err) => {
      if (err) {
        console.log(err);

        return res.status(500).json({
          message: "Task update failed",
        });
      }

      res.status(200).json({
        message: "Task updated successfully ✅",
      });
    }
  );
});

app.delete("/delete-task/:id", (req, res) => {
  const { id } = req.params;

  const sql = "DELETE FROM tasks WHERE id = ?";

  db.query(sql, [id], (err) => {
    if (err) {
      console.log(err);

      return res.status(500).json({
        message: "Task deletion failed",
      });
    }

    res.status(200).json({
      message: "Task deleted successfully ✅",
    });
  });
});

app.put("/reset-password", async (req, res) => {
  const { email, newPassword } = req.body;

 if (result.length === 0) {
  return res.status(404).json({
    message: "No account found with this email",
  });
}

  const checkSql = "SELECT * FROM users WHERE email = ?";

  db.query(checkSql, [email], async (err, result) => {
    if (err) {
      console.log(err);
      return res.status(500).json({
        message: "Server error",
      });
    }

    if (result.length === 0) {
      return res.status(404).json({
        message: "Email not found",
      });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    const updateSql = "UPDATE users SET password = ? WHERE email = ?";

    db.query(updateSql, [hashedPassword, email], (err) => {
      if (err) {
        console.log(err);
        return res.status(500).json({
          message: "Password reset failed",
        });
      }

      res.status(200).json({
        message: "Password reset successfully ✅",
      });
    });
  });
});

app.post("/admin-login", (req, res) => {
  const { password } = req.body;

  if (password === process.env.ADMIN_PASSWORD) {
    return res.status(200).json({
      message: "Admin access granted ✅",
    });
  }

  res.status(401).json({
    message: "Invalid admin password",
  });
});

app.get("/admin-backup", (req, res) => {
  const usersSql = `
    SELECT id, name, email, created_at
    FROM users
  `;

  const tasksSql = `
    SELECT *
    FROM tasks
  `;

  db.query(usersSql, (err, users) => {
    if (err) {
      return res.status(500).json({
        message: "Failed to fetch users",
      });
    }

    db.query(tasksSql, (err, tasks) => {
      if (err) {
        return res.status(500).json({
          message: "Failed to fetch tasks",
        });
      }

      res.status(200).json({
        users,
        tasks,
      });
    });
  });
});

app.get("/add-recurring-column", (req, res) => {
  const sql = `
    ALTER TABLE tasks
    ADD COLUMN repeat_type VARCHAR(50) DEFAULT 'None'
  `;

  db.query(sql, (err) => {
    if (err) {
      console.log(err);

      if (err.code === "ER_DUP_FIELDNAME") {
        return res.send("repeat_type column already exists ✅");
      }

      return res.status(500).send("Failed to add repeat_type column ❌");
    }

    res.send("repeat_type column added successfully ✅");
  });
});

app.get("/update-due-date-column", (req, res) => {
  const sql = `
    ALTER TABLE tasks
    MODIFY due_date DATETIME
  `;

  db.query(sql, (err) => {
    if (err) {
      console.log(err);
      return res.status(500).send("Failed to update due_date column ❌");
    }

    res.send("due_date column updated to DATETIME successfully ✅");
  });
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});