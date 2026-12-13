using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SYNC.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddAttendanceAndPayrollFields : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<decimal>(
                name: "HourlyRate",
                table: "Users",
                type: "numeric",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "TaxStatus",
                table: "Users",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "ActualHoursWorked",
                table: "ShiftAssignments",
                type: "numeric",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "IsPresent",
                table: "ShiftAssignments",
                type: "boolean",
                nullable: false,
                defaultValue: false);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "HourlyRate",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "TaxStatus",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "ActualHoursWorked",
                table: "ShiftAssignments");

            migrationBuilder.DropColumn(
                name: "IsPresent",
                table: "ShiftAssignments");
        }
    }
}
