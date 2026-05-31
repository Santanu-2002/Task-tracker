const router = require("express").Router();
const { createProject, getProjects, deleteProject } = require("../controllers/projectController");
const { protect } = require("../middleware/auth");
const { allowRoles } = require("../middleware/rbac");

router.use(protect);

router.get("/",    getProjects);
router.post("/",   allowRoles("ADMIN", "MANAGER"), createProject);
router.delete("/:id", allowRoles("ADMIN"), deleteProject);

module.exports = router;
