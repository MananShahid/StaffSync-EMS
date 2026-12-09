import Team from "../models/Team.js";
import Employee from "../models/Employee.js";
import User from "../models/User.js";
import { notify, logAudit } from "../utils/helpers.js";

// Who may create teams: the manager portal asks for exactly this.
const CREATOR_ROLES = new Set(["manager", "admin", "hr"]);

// Approvers (manager/admin/hr) see everything; plain employees see only teams
// they lead or belong to.
const canSeeAll = (user) => CREATOR_ROLES.has(user.role) || user.role === "hr";

const hydrate = async (teams) => {
  await Promise.all(
    teams.map((t) =>
      t.populate([
        { path: "lead", select: "fullName employeeCode designation department profilePhoto" },
        { path: "members", select: "fullName employeeCode designation department profilePhoto" },
        { path: "createdBy", select: "name" },
      ])
    )
  );
};

// POST /api/teams  { name, description?, memberIds?[], leadId? }
export const createTeam = async (req, res) => {
  try {
    if (!CREATOR_ROLES.has(req.user.role))
      return res.status(403).json({ message: "Only managers, HR and admin can create teams" });

    const { name, description, memberIds, leadId } = req.body;
    if (!name || !String(name).trim())
      return res.status(400).json({ message: "Team name is required" });

    // A manager (or HR) with an employee profile leads the team they create.
    // An admin is a system account with no Employee record, so the admin picks
    // the employee who leads the team instead.
    let lead = req.user.employee ? String(req.user.employee) : "";
    if (!lead) {
      if (!leadId)
        return res.status(400).json({ message: "Select the employee who will lead this team" });
      const chosen = await Employee.findById(leadId).select("_id");
      if (!chosen) return res.status(400).json({ message: "Selected team lead does not exist" });
      lead = String(chosen._id);
    }

    // The lead is always part of the team.
    const members = [...new Set([lead, ...(memberIds || []).map(String)])];

    // Validate that every member exists.
    const found = await Employee.find({ _id: { $in: members } }).select("_id");
    if (found.length !== members.length)
      return res.status(400).json({ message: "One or more selected members do not exist" });

    const team = await Team.create({
      name: String(name).trim(),
      description: (description || "").trim(),
      lead,
      members,
      createdBy: req.user._id,
    });

    await logAudit(req, "team.created", `${team.name} (${members.length} members)`);

    // Let everyone added know (the lead already sees it in their portal).
    const others = members.filter((m) => String(m) !== String(lead));
    if (others.length) {
      const users = await User.find({ employee: { $in: others } }).select("_id");
      for (const u of users) {
        await notify(u._id, "Added to a team", `You were added to the team "${team.name}".`, "system", "/app/teams");
      }
    }

    await hydrate([team]);
    res.status(201).json({ message: "Team created", team });
  } catch (err) {
    if (err.code === 11000)
      return res.status(409).json({ message: "You already have a team with this name" });
    res.status(500).json({ message: err.message });
  }
};

// GET /api/teams — approvers see all teams; employees see their own
export const listTeams = async (req, res) => {
  try {
    const filter = canSeeAll(req.user)
      ? {}
      : { members: req.user.employee };

    const teams = await Team.find(filter).sort({ createdAt: -1 });
    await hydrate(teams);

    res.json({ teams, me: req.user.employee || null });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/teams/mine — teams I lead or belong to (any role)
export const myTeams = async (req, res) => {
  try {
    if (!req.user.employee) return res.json({ teams: [], me: null });
    const teams = await Team.find({ members: req.user.employee }).sort({ createdAt: -1 });
    await hydrate(teams);
    res.json({ teams, me: req.user.employee });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// PUT /api/teams/:id  { name?, description?, memberIds?, leadId? }
// Lead or creator may edit; admin/hr may edit any team.
export const updateTeam = async (req, res) => {
  try {
    const team = await Team.findById(req.params.id);
    if (!team) return res.status(404).json({ message: "Team not found" });

    const isLead = req.user.employee && String(team.lead) === String(req.user.employee);
    if (!isLead && !["admin", "hr"].includes(req.user.role))
      return res.status(403).json({ message: "Only the team lead, HR or admin can edit this team" });

    const { name, description, memberIds, leadId } = req.body;

    if (name !== undefined) {
      if (!String(name).trim()) return res.status(400).json({ message: "Team name cannot be empty" });
      team.name = String(name).trim();
    }
    if (description !== undefined) team.description = String(description).trim();

    if (memberIds !== undefined) {
      // The lead always stays in the team.
      const members = [...new Set([String(team.lead), ...(memberIds || []).map(String)])];
      const found = await Employee.find({ _id: { $in: members } }).select("_id");
      if (found.length !== members.length)
        return res.status(400).json({ message: "One or more selected members do not exist" });
      const before = team.members.map(String);
      team.members = members;
      team._addedMembers = members.filter((m) => !before.includes(m));
    }

    if (leadId !== undefined) {
      const lead = await Employee.findById(leadId).select("_id");
      if (!lead) return res.status(400).json({ message: "New lead does not exist" });
      team.lead = lead._id;
      if (!team.members.map(String).includes(String(lead._id))) team.members.push(lead._id);
    }

    await team.save();
    await logAudit(req, "team.updated", team.name);

    if (team._addedMembers?.length) {
      const users = await User.find({ employee: { $in: team._addedMembers } }).select("_id");
      for (const u of users) {
        await notify(u._id, "Added to a team", `You were added to the team "${team.name}".`, "system", "/app/teams");
      }
    }

    await hydrate([team]);
    res.json({ message: "Team updated", team });
  } catch (err) {
    if (err.code === 11000)
      return res.status(409).json({ message: "You already have a team with this name" });
    res.status(500).json({ message: err.message });
  }
};

// DELETE /api/teams/:id — lead, admin or HR
export const deleteTeam = async (req, res) => {
  try {
    const team = await Team.findById(req.params.id);
    if (!team) return res.status(404).json({ message: "Team not found" });

    const isLead = req.user.employee && String(team.lead) === String(req.user.employee);
    if (!isLead && !["admin", "hr"].includes(req.user.role))
      return res.status(403).json({ message: "Only the team lead, HR or admin can delete this team" });

    await team.deleteOne();
    await logAudit(req, "team.deleted", team.name);
    res.json({ message: "Team deleted" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
