const router = require("express").Router();
const { getUsers, deleteUser, updateUserRole } = require("../controllers/userController");
const { protect } = require("../middleware/auth");
const { allowRoles } = require("../middleware/rbac");

router.use(protect);
router.use(allowRoles("ADMIN")); 

router.get("/", getUsers);
router.delete("/:id", deleteUser);
router.patch("/:id/role", updateUserRole);

module.exports = router;
