import mongoose from "mongoose";

// A named team: one lead (defaults to the creator) plus any number of members.
// Teams are independent of the reportingManager chain — the manager chain still
// drives approvals; teams are for grouping people on the manager portal.
const teamSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 400, default: "" },

    // Employee who leads the team. Defaults to the creator on the server.
    lead: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", required: true },

    // Employee ids in the team (the lead may or may not be listed here).
    members: [{ type: mongoose.Schema.Types.ObjectId, ref: "Employee" }],

    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

// A manager should not create two teams with the same name.
teamSchema.index({ lead: 1, name: 1 }, { unique: true });

const Team = mongoose.models.Team || mongoose.model("Team", teamSchema);

export default Team;
