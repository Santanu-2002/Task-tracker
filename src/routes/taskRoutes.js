const router = require("express").Router();
const {
  getTasks, getTask, createTask, updateTask,
  updateTaskStatus, deleteTask, getAnalytics,
} = require("../controllers/taskController");
const { protect } = require("../middleware/auth");
const { allowRoles } = require("../middleware/rbac");

router.use(protect);

router.get("/analytics", allowRoles("ADMIN", "MANAGER"), getAnalytics);

router.route("/")
  .get(getTasks)
  .post(allowRoles("ADMIN", "MANAGER"), createTask);

router.route("/:id")
  .get(getTask)
  .put(updateTask)
  .delete(allowRoles("ADMIN", "MANAGER"), deleteTask);

router.patch("/:id/status", updateTaskStatus);

module.exports = router;
