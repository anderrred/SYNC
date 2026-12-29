using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SYNC.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddFakturowniaExportFields : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                ALTER TABLE "Users" ADD COLUMN IF NOT EXISTS "FakturowniaClientId" integer;
                ALTER TABLE "ShiftAssignments" ADD COLUMN IF NOT EXISTS "ExportedToFakturownia" boolean NOT NULL DEFAULT FALSE;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "FakturowniaClientId",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "ExportedToFakturownia",
                table: "ShiftAssignments");
        }
    }
}
